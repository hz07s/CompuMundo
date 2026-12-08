import ExcelJS from 'exceljs';

export const CONTENT_TYPE_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export const RELLENO_ENCABEZADO: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE3EFEC' },
};

/** Agrega una hoja con encabezado fijo, filtros y anchos. */
export function agregarHoja(
  libro: ExcelJS.Workbook,
  nombre: string,
  columnas: { encabezado: string; ancho: number }[],
  filas: unknown[][],
): ExcelJS.Worksheet {
  const hoja = libro.addWorksheet(nombre, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  hoja.columns = columnas.map((c) => ({
    header: c.encabezado,
    width: c.ancho,
  }));
  const cab = hoja.getRow(1);
  cab.font = { bold: true };
  cab.eachCell((c) => (c.fill = RELLENO_ENCABEZADO));
  filas.forEach((f) => hoja.addRow(f));
  if (columnas.length) {
    hoja.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: columnas.length },
    };
  }
  return hoja;
}

/** Fecha AAAA-MM-DD como fecha de Excel (se ordena y filtra bien). */
export function fechaExcel(fecha: string | null): Date | null {
  return fecha ? new Date(`${fecha}T00:00:00Z`) : null;
}
