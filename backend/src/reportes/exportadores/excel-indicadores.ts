import ExcelJS from 'exceljs';
import { agregarHoja } from '../../common/utils/excel';
import type { IndicadoresDto } from '../dto/indicadores.dto';

const DIAS = [
  '',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];
const CATEGORIA_LECTOR: Record<string, string> = {
  ESTUDIANTE: 'Estudiante',
  DOCENTE: 'Docente',
  ADMINISTRATIVO: 'Administrativo',
};

/** Indicadores en Excel, para el informe semestral de la biblioteca (ADR-022). */
export async function generarExcelIndicadores(
  d: IndicadoresDto,
): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'CompuMundo CEDIS';
  const k = d.kpis;
  const resumen = agregarHoja(
    libro,
    'Resumen',
    [
      { encabezado: 'Indicador', ancho: 44 },
      { encabezado: 'Valor', ancho: 16 },
    ],
    [
      ['Periodo (fecha del préstamo)', `${d.desde} a ${d.hasta}`],
      ['Préstamos', k.prestamos],
      ['Lectores atendidos', k.lectoresAtendidos],
      ['Préstamos devueltos', k.devueltos],
      ['Devueltos con atraso', k.devueltosConAtraso],
      ['Tasa de devoluciones tardías (%)', k.tasaAtraso ?? '—'],
      ['Días promedio de préstamo', k.promedioDiasPrestamo ?? '—'],
      ['Préstamos renovados', k.renovados],
      [
        'Uso de la colección (% de ejemplares prestados)',
        k.usoColeccion ?? '—',
      ],
      ['Préstamos activos hoy', k.activosHoy],
      ['Préstamos vencidos hoy', k.vencidosHoy],
    ],
  );
  resumen.autoFilter = undefined;
  agregarHoja(
    libro,
    'Por mes',
    [
      { encabezado: 'Mes', ancho: 12 },
      { encabezado: 'Préstamos', ancho: 12 },
      { encabezado: 'Devueltos', ancho: 12 },
      { encabezado: 'Con atraso', ancho: 12 },
    ],
    d.porMes.map((m) => [m.mes, m.prestamos, m.devueltos, m.conAtraso]),
  );
  agregarHoja(
    libro,
    'Obras más pedidas',
    [
      { encabezado: 'Título', ancho: 48 },
      { encabezado: 'Autores', ancho: 36 },
      { encabezado: 'Categoría', ancho: 26 },
      { encabezado: 'Préstamos', ancho: 12 },
      { encabezado: 'Ejemplares', ancho: 12 },
    ],
    d.obrasMasPedidas.map((o) => [
      o.titulo,
      o.autores,
      o.categoria,
      o.prestamos,
      o.ejemplares,
    ]),
  );
  agregarHoja(
    libro,
    'Por categoría',
    [
      { encabezado: 'Categoría de la obra', ancho: 32 },
      { encabezado: 'Préstamos', ancho: 12 },
    ],
    d.porCategoriaObra.map((c) => [c.categoria, c.prestamos]),
  );
  agregarHoja(
    libro,
    'Por tipo de lector',
    [
      { encabezado: 'Tipo de lector', ancho: 20 },
      { encabezado: 'Préstamos', ancho: 12 },
    ],
    d.porCategoriaLector.map((c) => [
      CATEGORIA_LECTOR[c.categoria] ?? c.categoria,
      c.prestamos,
    ]),
  );
  agregarHoja(
    libro,
    'Lectores más activos',
    [
      { encabezado: 'Lector', ancho: 36 },
      { encabezado: 'DNI', ancho: 12 },
      { encabezado: 'Código', ancho: 12 },
      { encabezado: 'Tipo', ancho: 16 },
      { encabezado: 'Préstamos', ancho: 12 },
      { encabezado: 'Con atraso', ancho: 12 },
    ],
    d.lectoresMasActivos.map((l) => [
      l.nombre,
      l.dni,
      l.codigo ?? '',
      CATEGORIA_LECTOR[l.categoria] ?? l.categoria,
      l.prestamos,
      l.conAtraso,
    ]),
  );
  agregarHoja(
    libro,
    'Por día',
    [
      { encabezado: 'Día', ancho: 12 },
      { encabezado: 'Préstamos', ancho: 12 },
    ],
    d.porDiaSemana.map((x) => [DIAS[x.dia] ?? x.dia, x.prestamos]),
  );
  return Buffer.from(await libro.xlsx.writeBuffer());
}
