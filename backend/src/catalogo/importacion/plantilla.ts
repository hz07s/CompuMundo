import ExcelJS from 'exceljs';
import { MAX_EJEMPLARES_POR_ALTA } from '../dto/crear-obra.dto';
import { BOM } from '../../common/importacion/lector-archivo';
import { COLUMNAS } from './filas-catalogo';
import { MAX_FILAS_IMPORTACION } from './importacion-catalogo.service';

const FILAS_CON_AYUDA = 1000;
const GRIS = 'FF5F6B6D';
const RELLENO_ENCABEZADO: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE3EFEC' },
};

const EJEMPLOS: (string | number)[][] = [
  [
    'Los ríos profundos',
    'José María Arguedas',
    'Literatura peruana',
    2011,
    '',
    '',
    4,
  ],
  [
    'Química',
    'Raymond Chang; Kenneth A. Goldsby',
    'Ciencia y tecnología',
    '28/01/2013',
    2013,
    '',
    2,
  ],
  [
    'Comentarios reales de los Incas',
    'Inca Garcilaso de la Vega',
    'Literatura peruana',
    2009,
    '',
    1,
    1,
  ],
];

/**
 * Plantilla de carga masiva: hoja «Catálogo» lista para llenar (con la lista
 * de categorías existentes y validaciones de Excel) e «Instrucciones» con
 * ejemplos, que no se importan.
 */
export async function generarPlantillaXlsx(
  categorias: string[],
): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'CompuMundo CEDIS';

  const hoja = libro.addWorksheet('Catálogo', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  hoja.columns = COLUMNAS.map((c) => ({
    header: c.encabezado,
    key: c.campo,
    width: c.ancho,
  }));
  const encabezado = hoja.getRow(1);
  encabezado.font = { bold: true };
  encabezado.height = 20;
  COLUMNAS.forEach((c, i) => {
    const celda = encabezado.getCell(i + 1);
    celda.fill = RELLENO_ENCABEZADO;
    celda.note = c.nota;
  });

  // Lista de categorías en una hoja oculta; se puede escribir una nueva igual.
  const listas = libro.addWorksheet('Listas', { state: 'veryHidden' });
  categorias.forEach((cat, i) => (listas.getCell(i + 1, 1).value = cat));
  const columna = (campo: string) =>
    COLUMNAS.findIndex((c) => c.campo === campo) + 1;
  for (let f = 2; f <= FILAS_CON_AYUDA + 1; f++) {
    if (categorias.length) {
      hoja.getCell(f, columna('categoria')).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: [`Listas!$A$1:$A$${categorias.length}`],
        showErrorMessage: false,
      };
    }
    hoja.getCell(f, columna('cantidad')).dataValidation = {
      type: 'whole',
      operator: 'between',
      allowBlank: true,
      formulae: [1, MAX_EJEMPLARES_POR_ALTA],
      showErrorMessage: true,
      errorTitle: 'Ejemplares',
      error: `Escriba un número entero entre 1 y ${MAX_EJEMPLARES_POR_ALTA}`,
    };
    hoja.getCell(f, columna('volumen')).dataValidation = {
      type: 'whole',
      operator: 'greaterThanOrEqual',
      allowBlank: true,
      formulae: [1],
      showErrorMessage: true,
      errorTitle: 'Volumen',
      error: 'Escriba el número del tomo (1, 2, 3…) o déjelo vacío',
    };
    // Texto para que Excel no convierta "2011" o "15/04/2011" a otro formato.
    hoja.getCell(f, columna('fechaPublicacion')).numFmt = '@';
  }

  const ayuda = libro.addWorksheet('Instrucciones');
  ayuda.getColumn(1).width = 34;
  ayuda.getColumn(2).width = 80;
  const lineas: [string, string][] = [
    ['Cómo cargar el catálogo', ''],
    [
      '1.',
      'Llene la hoja «Catálogo»: una fila por obra (título, volumen y edición).',
    ],
    [
      '2.',
      'En «Ejemplares» indique cuántas copias físicas tiene; el sistema les da un código CEDIS a cada una.',
    ],
    [
      '3.',
      'En CompuMundo, Catálogo → Importar desde archivo: suba este archivo y revise la vista previa.',
    ],
    [
      '4.',
      'Solo se importan las filas sin errores. Corrija las demás y vuelva a subir solo esas.',
    ],
    ['', ''],
    [
      'Si la obra ya está en el catálogo',
      'Con el mismo título, autores, volumen y año de edición, no se duplica: solo se le agregan los ejemplares.',
    ],
    [
      'Varios autores',
      'Sepárelos con punto y coma: «Raymond Chang; Kenneth A. Goldsby».',
    ],
    [
      'Fecha de publicación',
      'Basta el año (2011). También se acepta 04/2011, 15/04/2011 o 2011-04-15.',
    ],
    ['Límite', `Hasta ${MAX_FILAS_IMPORTACION} filas por archivo.`],
    [
      'CSV',
      'También puede guardar la hoja como CSV (separado por comas o por punto y coma).',
    ],
    ['', ''],
    ['Ejemplos (esta hoja no se importa)', ''],
  ];
  lineas.forEach(([a, b]) => ayuda.addRow([a, b]));
  ayuda.getRow(1).font = { bold: true, size: 14 };
  [7, 8, 9, 10, 11].forEach(
    (n) => (ayuda.getRow(n).getCell(1).font = { bold: true }),
  );
  ayuda.getRow(13).font = { bold: true };
  const cab = ayuda.addRow(COLUMNAS.map((c) => c.encabezado));
  cab.font = { bold: true };
  cab.eachCell((c) => (c.fill = RELLENO_ENCABEZADO));
  EJEMPLOS.forEach((e) => {
    ayuda.addRow(e).font = { italic: true, color: { argb: GRIS } };
  });

  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** Plantilla CSV con punto y coma y BOM, como la abre Excel en español. */
export function generarPlantillaCsv(): Buffer {
  return Buffer.from(
    `${BOM}${COLUMNAS.map((c) => c.encabezado).join(';')}\r\n`,
    'utf8',
  );
}
