import ExcelJS from 'exceljs';
import { agregarHoja, fechaExcel } from '../common/utils/excel';
import { PrestamoListadoDto } from './dto/consultar-prestamos.dto';

const NOMBRE_ESTADO = {
  VIGENTE: 'Vigente',
  VENCIDO: 'Vencido',
  DEVUELTO: 'Devuelto',
} as const;

/** HU-008: historial filtrado en Excel. El DNI va enmascarado, igual que en pantalla (RNF-02). */
export async function generarExcelHistorial(
  filas: PrestamoListadoDto[],
): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'CompuMundo CEDIS';
  const hoja = agregarHoja(
    libro,
    'Préstamos',
    [
      { encabezado: 'Fecha de préstamo', ancho: 18 },
      { encabezado: 'Código', ancho: 20 },
      { encabezado: 'Título', ancho: 42 },
      { encabezado: 'Lector', ancho: 32 },
      { encabezado: 'DNI', ancho: 12 },
      { encabezado: 'Devolver hasta', ancho: 16 },
      { encabezado: 'Devuelto el', ancho: 14 },
      { encabezado: 'Estado', ancho: 12 },
      { encabezado: 'Días de atraso', ancho: 14 },
      { encabezado: 'Justificación', ancho: 50 },
      { encabezado: 'Registrado por', ancho: 16 },
    ],
    filas.map((p) => [
      fechaExcel(p.fechaPrestamo),
      p.ejemplar.codigo,
      p.ejemplar.titulo,
      `${p.lector.apellidos}, ${p.lector.nombres}`,
      p.lector.dni,
      fechaExcel(p.fechaDevolucion),
      fechaExcel(p.fechaDevuelto),
      NOMBRE_ESTADO[p.estado],
      p.diasAtraso,
      p.justificacion ?? '',
      p.registradoPor ?? '',
    ]),
  );
  [1, 6, 7].forEach((c) => (hoja.getColumn(c).numFmt = 'dd/mm/yyyy'));
  return Buffer.from(await libro.xlsx.writeBuffer());
}
