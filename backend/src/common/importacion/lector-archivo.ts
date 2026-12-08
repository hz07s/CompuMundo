import ExcelJS from 'exceljs';

/** Marca de orden de bytes UTF-8: Excel la usa para reconocer la codificación. */
export const BOM = String.fromCharCode(0xfeff);

/** Celda ya convertida a texto o a fecha (las fechas de Excel llegan como Date). */
export type Celda = string | Date;

/** Tabla leída del archivo: la primera fila es el encabezado. */
export type Tabla = Celda[][];

export class ArchivoInvalidoError extends Error {}

const FIRMA_ZIP = [0x50, 0x4b, 0x03, 0x04];

/** ¿Es un .xlsx? Se mira el contenido (un ZIP), no solo la extensión. */
export function esXlsx(buffer: Buffer): boolean {
  return FIRMA_ZIP.every((b, i) => buffer[i] === b);
}

/**
 * Excel en Windows en español guarda "CSV (delimitado por comas)" en
 * Windows-1252 y con punto y coma. Si el archivo no es UTF-8 válido se lee
 * como Windows-1252 para no romper tildes ni eñes.
 */
export function decodificarTexto(buffer: Buffer): string {
  let texto: string;
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    texto = new TextDecoder('windows-1252').decode(buffer);
  }
  return texto.startsWith(BOM) ? texto.slice(1) : texto;
}

/** Delimitador más frecuente en la primera línea, fuera de comillas. */
export function detectarDelimitador(texto: string): string {
  const conteo: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  let entreComillas = false;
  for (const c of texto) {
    if (c === '"') entreComillas = !entreComillas;
    else if (!entreComillas && (c === '\n' || c === '\r')) break;
    else if (!entreComillas && c in conteo) conteo[c] += 1;
  }
  const [delimitador, veces] = Object.entries(conteo).sort(
    (a, b) => b[1] - a[1],
  )[0];
  return veces > 0 ? delimitador : ',';
}

/** CSV según RFC 4180: comillas dobles, comillas escapadas ("") y saltos de línea dentro de comillas. */
export function leerCsv(
  texto: string,
  delimitador = detectarDelimitador(texto),
): Tabla {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = '';
  let entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') {
        campo += '"';
        i++;
      } else if (c === '"') {
        entreComillas = false;
      } else {
        campo += c;
      }
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === delimitador) {
      fila.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = '';
    } else {
      campo += c;
    }
  }
  if (campo !== '' || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas;
}

function valorCelda(valor: ExcelJS.CellValue): Celda {
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) return valor;
  if (typeof valor === 'object') {
    if ('richText' in valor) return valor.richText.map((t) => t.text).join('');
    if ('text' in valor) return String(valor.text);
    if ('result' in valor) return valorCelda(valor.result);
    return '';
  }
  return String(valor);
}

/** Primera hoja con datos del libro. */
export async function leerXlsx(buffer: Buffer): Promise<Tabla> {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch {
    throw new ArchivoInvalidoError(
      'No se pudo leer el archivo de Excel. Guárdelo de nuevo como .xlsx e inténtelo otra vez',
    );
  }
  const hoja = libro.worksheets.find((h) => h.actualRowCount > 0);
  if (!hoja) return [];
  const filas: Tabla = [];
  hoja.eachRow({ includeEmpty: true }, (row, numero) => {
    const celdas: Celda[] = [];
    for (let c = 1; c <= hoja.columnCount; c++) {
      celdas.push(valorCelda(row.getCell(c).value));
    }
    filas[numero - 1] = celdas;
  });
  // Las filas solo con formato (validaciones de la plantilla) no cuentan.
  const tabla = Array.from(filas, (f) => f ?? []);
  while (
    tabla.length &&
    tabla[tabla.length - 1].every((c) => c === '' || c === undefined)
  ) {
    tabla.pop();
  }
  return tabla;
}

/** Lee un .xlsx o un .csv y devuelve sus filas. */
export async function leerArchivo(buffer: Buffer): Promise<Tabla> {
  if (esXlsx(buffer)) return leerXlsx(buffer);
  const texto = decodificarTexto(buffer);
  if (texto.includes('\u0000')) {
    throw new ArchivoInvalidoError(
      'El archivo no es una hoja de cálculo. Use la plantilla en Excel (.xlsx) o CSV',
    );
  }
  return leerCsv(texto);
}
