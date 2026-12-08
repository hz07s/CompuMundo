import ExcelJS from 'exceljs';
import { agregarHoja, fechaExcel } from '../common/utils/excel';

export interface FilaObraExportada {
  titulo: string;
  autores: string[];
  categoria: string;
  fechaPublicacion: string;
  anioEdicion: number;
  volumen: number | null;
  total: number;
  disponibles: number;
}

export interface FilaEjemplarExportado {
  codigo: string;
  titulo: string;
  volumen: number | null;
  categoria: string;
  estado: string;
  alta: Date;
}

/**
 * Catálogo para inventario: una hoja por obra (con disponibilidad) y otra
 * por ejemplar, para verificar los estantes código por código.
 */
export async function generarExcelCatalogo(
  obras: FilaObraExportada[],
  ejemplares: FilaEjemplarExportado[],
): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'CompuMundo CEDIS';
  agregarHoja(
    libro,
    'Obras',
    [
      { encabezado: 'Título', ancho: 45 },
      { encabezado: 'Autores', ancho: 35 },
      { encabezado: 'Categoría', ancho: 26 },
      { encabezado: 'Fecha de publicación', ancho: 20 },
      { encabezado: 'Año de edición', ancho: 15 },
      { encabezado: 'Volumen', ancho: 10 },
      { encabezado: 'Ejemplares', ancho: 12 },
      { encabezado: 'Disponibles', ancho: 12 },
    ],
    obras.map((o) => [
      o.titulo,
      o.autores.join('; '),
      o.categoria,
      fechaExcel(o.fechaPublicacion),
      o.anioEdicion,
      o.volumen,
      o.total,
      o.disponibles,
    ]),
  ).getColumn(4).numFmt = 'dd/mm/yyyy';

  const hoja = agregarHoja(
    libro,
    'Ejemplares',
    [
      { encabezado: 'Código', ancho: 20 },
      { encabezado: 'Título', ancho: 45 },
      { encabezado: 'Volumen', ancho: 10 },
      { encabezado: 'Categoría', ancho: 26 },
      { encabezado: 'Estado', ancho: 14 },
      { encabezado: 'Fecha de alta', ancho: 16 },
      { encabezado: 'Verificado en estante', ancho: 22 },
    ],
    ejemplares.map((e) => [
      e.codigo,
      e.titulo,
      e.volumen,
      e.categoria,
      e.estado === 'PRESTADO' ? 'Prestado' : 'Disponible',
      e.alta,
      '',
    ]),
  );
  hoja.getColumn(6).numFmt = 'dd/mm/yyyy';
  return Buffer.from(await libro.xlsx.writeBuffer());
}
