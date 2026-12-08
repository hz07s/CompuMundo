import ExcelJS from 'exceljs';
import { RELLENO_ENCABEZADO } from '../utils/excel';
import {
  ArchivoInvalidoError,
  BOM,
  type Celda,
  type Tabla,
} from './lector-archivo';

/** Columna de una plantilla de carga masiva (ADR-021, ADR-022). */
export interface ColumnaImportacion<C extends string> {
  campo: C;
  encabezado: string;
  /** Ayuda que Excel muestra al pasar sobre el encabezado. */
  nota: string;
  ancho: number;
  /** Otros nombres de columna aceptados (se comparan normalizados). */
  alias: string[];
  obligatoria?: boolean;
  /** La celda se guarda como texto para que Excel no la convierta (fechas, DNI). */
  comoTexto?: boolean;
  /** Valores sugeridos en una lista desplegable (se puede escribir otro). */
  lista?: string[];
}

/** Minúsculas, sin tildes, sin paréntesis ni signos. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** Texto de una celda (una fecha de Excel se lee como AAAA-MM-DD). */
export const textoCelda = (c: Celda | undefined): string =>
  c instanceof Date ? c.toISOString().slice(0, 10) : (c ?? '').trim();

/**
 * Busca el encabezado en las primeras filas (puede haber un título encima),
 * reconoce cada columna por su nombre o un alias y exige las obligatorias.
 */
export function ubicarEncabezadoDe<C extends string>(
  tabla: Tabla,
  columnas: readonly ColumnaImportacion<C>[],
  nombrePlantilla: string,
): { filaEncabezado: number; columnas: Map<C, number> } {
  const porAlias = new Map<string, C>();
  for (const c of columnas) {
    for (const a of [c.encabezado, ...c.alias])
      porAlias.set(normalizar(a), c.campo);
  }
  const obligatorias = columnas.filter((c) => c.obligatoria);
  for (let f = 0; f < Math.min(tabla.length, 10); f++) {
    const encontradas = new Map<C, number>();
    tabla[f].forEach((celda, i) => {
      const campo = porAlias.get(normalizar(textoCelda(celda)));
      if (campo && !encontradas.has(campo)) encontradas.set(campo, i);
    });
    if (encontradas.size >= Math.min(3, obligatorias.length)) {
      const faltan = obligatorias.filter((c) => !encontradas.has(c.campo));
      if (faltan.length) {
        throw new ArchivoInvalidoError(
          `Faltan columnas obligatorias: ${faltan.map((c) => c.encabezado).join(', ')}. Use la plantilla de ${nombrePlantilla}`,
        );
      }
      return { filaEncabezado: f, columnas: encontradas };
    }
  }
  throw new ArchivoInvalidoError(
    `No se encontró el encabezado (${obligatorias.map((c) => c.encabezado).join(', ')}). Use la plantilla de ${nombrePlantilla}`,
  );
}

const FILAS_CON_AYUDA = 1000;
const GRIS = 'FF5F6B6D';

/**
 * Plantilla .xlsx: hoja de datos con encabezado, notas, listas desplegables y
 * formato de texto donde corresponde; hoja «Instrucciones» con ejemplos que no
 * se importan.
 */
export async function generarPlantillaGenerica<C extends string>(opciones: {
  hoja: string;
  columnas: readonly ColumnaImportacion<C>[];
  instrucciones: [string, string][];
  ejemplos: (string | number)[][];
}): Promise<Buffer> {
  const { columnas } = opciones;
  const libro = new ExcelJS.Workbook();
  libro.creator = 'CompuMundo CEDIS';
  const hoja = libro.addWorksheet(opciones.hoja, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  hoja.columns = columnas.map((c) => ({
    header: c.encabezado,
    key: c.campo,
    width: c.ancho,
  }));
  const encabezado = hoja.getRow(1);
  encabezado.font = { bold: true };
  encabezado.height = 20;
  columnas.forEach((c, i) => {
    const celda = encabezado.getCell(i + 1);
    celda.fill = RELLENO_ENCABEZADO;
    celda.note = c.nota;
  });

  const listas = libro.addWorksheet('Listas', { state: 'veryHidden' });
  columnas.forEach((c, i) => {
    const col = i + 1;
    if (c.lista?.length) {
      c.lista.forEach((v, k) => (listas.getCell(k + 1, col).value = v));
    }
    for (let f = 2; f <= FILAS_CON_AYUDA + 1; f++) {
      const celda = hoja.getCell(f, col);
      if (c.comoTexto) celda.numFmt = '@';
      if (c.lista?.length) {
        const letra = listas.getColumn(col).letter;
        celda.dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`Listas!$${letra}$1:$${letra}$${c.lista.length}`],
          showErrorMessage: false,
        };
      }
    }
  });

  const ayuda = libro.addWorksheet('Instrucciones');
  ayuda.getColumn(1).width = 34;
  ayuda.getColumn(2).width = 80;
  opciones.instrucciones.forEach(([a, b]) => ayuda.addRow([a, b]));
  ayuda.getRow(1).font = { bold: true, size: 14 };
  ayuda.addRow([]);
  ayuda.addRow(['Ejemplos (esta hoja no se importa)']).font = { bold: true };
  const cab = ayuda.addRow(columnas.map((c) => c.encabezado));
  cab.font = { bold: true };
  cab.eachCell((c) => (c.fill = RELLENO_ENCABEZADO));
  opciones.ejemplos.forEach((e) => {
    ayuda.addRow(e).font = { italic: true, color: { argb: GRIS } };
  });
  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** Plantilla CSV con punto y coma y BOM, como la abre Excel en español. */
export function generarPlantillaCsvGenerica<C extends string>(
  columnas: readonly ColumnaImportacion<C>[],
): Buffer {
  return Buffer.from(
    `${BOM}${columnas.map((c) => c.encabezado).join(';')}\r\n`,
    'utf8',
  );
}
