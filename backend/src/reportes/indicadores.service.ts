import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { enmascararDni } from '../common/utils/dni';
import { CategoriaLector } from '../lectores/entities/lector.entity';
import { hoyEnLima } from '../prestamos/dias-habiles.service';
import { VencidosService } from '../prestamos/vencidos.service';
import {
  ConsultarIndicadoresDto,
  IndicadoresDto,
  MesIndicadorDto,
} from './dto/indicadores.dto';

/** Periodo máximo del tablero: dos años de préstamos. */
export const MAX_DIAS_INDICADORES = 731;
const TOP = 10;

const n = (v: unknown): number => Number(v ?? 0);
const porcentaje = (parte: number, total: number): number | null =>
  total ? Math.round((parte / total) * 1000) / 10 : null;

/** Primer día del mes de hace `meses` meses (AAAA-MM-01). */
export function inicioDeMes(hoy: string, meses: number): string {
  const [a, m] = hoy.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 - meses, 1));
  return d.toISOString().slice(0, 10);
}

/** Meses AAAA-MM entre dos fechas, ambos incluidos. */
export function mesesEntre(desde: string, hasta: string): string[] {
  const meses: string[] = [];
  let [a, m] = desde.split('-').map(Number);
  const [af, mf] = hasta.split('-').map(Number);
  while (a < af || (a === af && m <= mf)) {
    meses.push(`${a}-${String(m).padStart(2, '0')}`);
    if (++m > 12) [a, m] = [a + 1, 1];
  }
  return meses;
}

/**
 * ADR-022 · Indicadores de la biblioteca para la Dirección de Escuela y el
 * informe semestral: uso por mes, colección más pedida, puntualidad de las
 * devoluciones y lectores más activos. Todo se agrega en PostgreSQL; el
 * periodo filtra por la fecha del préstamo.
 */
@Injectable()
export class IndicadoresService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly vencidos: VencidosService,
  ) {}

  async obtener(
    filtros: ConsultarIndicadoresDto,
    ahora: Date = new Date(),
  ): Promise<IndicadoresDto> {
    const hoy = hoyEnLima(ahora);
    const hasta = filtros.hasta ?? hoy;
    const desde = filtros.desde ?? inicioDeMes(hasta, 5);
    this.validarPeriodo(desde, hasta);
    await this.vencidos.marcar(ahora);

    const q = <T>(sql: string, params: unknown[] = [desde, hasta]) =>
      this.dataSource.query<T[]>(sql, params);
    const DEL_PERIODO = 'p.fecha_prestamo BETWEEN $1 AND $2';

    const [
      kpis,
      actuales,
      coleccion,
      porMes,
      porDia,
      obras,
      catObra,
      catLector,
      lectores,
    ] = await Promise.all([
      q<Record<string, string>>(
        `SELECT count(*) AS prestamos,
                  count(DISTINCT p.lector_id) AS lectores,
                  count(*) FILTER (WHERE p.estado = 'DEVUELTO') AS devueltos,
                  count(*) FILTER (WHERE p.estado = 'DEVUELTO' AND p.fecha_devuelto > p.fecha_devolucion) AS tardios,
                  avg(p.fecha_devuelto - p.fecha_prestamo) FILTER (WHERE p.estado = 'DEVUELTO') AS dias,
                  count(*) FILTER (WHERE p.renovaciones > 0) AS renovados
             FROM prestamos p WHERE ${DEL_PERIODO}`,
      ),
      q<Record<string, string>>(
        `SELECT count(*) FILTER (WHERE estado IN ('VIGENTE', 'VENCIDO')) AS activos,
                  count(*) FILTER (WHERE estado = 'VENCIDO') AS vencidos
             FROM prestamos`,
        [],
      ),
      q<Record<string, string>>(
        `SELECT count(*) AS total,
                  count(*) FILTER (WHERE EXISTS (
                    SELECT 1 FROM prestamos p WHERE p.ejemplar_id = e.id AND ${DEL_PERIODO}
                  )) AS usados
             FROM ejemplares e WHERE e.activo`,
      ),
      q<Record<string, string>>(
        `SELECT to_char(p.fecha_prestamo, 'YYYY-MM') AS mes,
                  count(*) AS prestamos,
                  count(*) FILTER (WHERE p.estado = 'DEVUELTO') AS devueltos,
                  count(*) FILTER (WHERE p.fecha_devuelto > p.fecha_devolucion) AS tardios
             FROM prestamos p WHERE ${DEL_PERIODO}
            GROUP BY 1 ORDER BY 1`,
      ),
      q<Record<string, string>>(
        `SELECT extract(isodow FROM p.fecha_prestamo) AS dia, count(*) AS prestamos
             FROM prestamos p WHERE ${DEL_PERIODO}
            GROUP BY 1 ORDER BY 1`,
      ),
      q<Record<string, string>>(
        `SELECT o.id, o.titulo, array_to_string(o.autores, '; ') AS autores, o.categoria,
                  count(*) AS prestamos,
                  (SELECT count(*) FROM ejemplares x WHERE x.obra_id = o.id AND x.activo) AS ejemplares
             FROM prestamos p
             JOIN ejemplares e ON e.id = p.ejemplar_id
             JOIN obras o ON o.id = e.obra_id
            WHERE ${DEL_PERIODO}
            GROUP BY o.id ORDER BY prestamos DESC, o.titulo LIMIT ${TOP}`,
      ),
      q<Record<string, string>>(
        `SELECT o.categoria, count(*) AS prestamos
             FROM prestamos p
             JOIN ejemplares e ON e.id = p.ejemplar_id
             JOIN obras o ON o.id = e.obra_id
            WHERE ${DEL_PERIODO}
            GROUP BY 1 ORDER BY 2 DESC, 1`,
      ),
      q<Record<string, string>>(
        `SELECT l.categoria, count(*) AS prestamos
             FROM prestamos p JOIN lectores l ON l.id = p.lector_id
            WHERE ${DEL_PERIODO}
            GROUP BY 1 ORDER BY 2 DESC, 1`,
      ),
      q<Record<string, string>>(
        `SELECT l.nombres, l.apellidos, l.dni, l.codigo, l.categoria,
                  count(*) AS prestamos,
                  count(*) FILTER (WHERE p.fecha_devuelto > p.fecha_devolucion
                                      OR p.estado = 'VENCIDO') AS tardios
             FROM prestamos p JOIN lectores l ON l.id = p.lector_id
            WHERE ${DEL_PERIODO}
            GROUP BY l.id ORDER BY prestamos DESC, l.apellidos, l.nombres LIMIT ${TOP}`,
      ),
    ]);

    const k = kpis[0] ?? {};
    const devueltos = n(k.devueltos);
    const tardios = n(k.tardios);
    const meses = new Map(porMes.map((m) => [m.mes, m]));
    return {
      desde,
      hasta,
      generadoEn: ahora.toISOString(),
      kpis: {
        prestamos: n(k.prestamos),
        lectoresAtendidos: n(k.lectores),
        devueltos,
        devueltosConAtraso: tardios,
        tasaAtraso: porcentaje(tardios, devueltos),
        promedioDiasPrestamo:
          k.dias == null ? null : Math.round(Number(k.dias) * 10) / 10,
        renovados: n(k.renovados),
        activosHoy: n(actuales[0]?.activos),
        vencidosHoy: n(actuales[0]?.vencidos),
        usoColeccion: porcentaje(
          n(coleccion[0]?.usados),
          n(coleccion[0]?.total),
        ),
      },
      porMes: mesesEntre(desde, hasta).map((mes): MesIndicadorDto => ({
        mes,
        prestamos: n(meses.get(mes)?.prestamos),
        devueltos: n(meses.get(mes)?.devueltos),
        conAtraso: n(meses.get(mes)?.tardios),
      })),
      porDiaSemana: porDia.map((d) => ({
        dia: n(d.dia),
        prestamos: n(d.prestamos),
      })),
      obrasMasPedidas: obras.map((o) => ({
        id: o.id,
        titulo: o.titulo,
        autores: o.autores,
        categoria: o.categoria,
        prestamos: n(o.prestamos),
        ejemplares: n(o.ejemplares),
      })),
      porCategoriaObra: catObra.map((c) => ({
        categoria: c.categoria,
        prestamos: n(c.prestamos),
      })),
      porCategoriaLector: catLector.map((c) => ({
        categoria: c.categoria,
        prestamos: n(c.prestamos),
      })),
      lectoresMasActivos: lectores.map((l) => ({
        nombre: `${l.nombres} ${l.apellidos}`,
        dni: enmascararDni(l.dni),
        codigo: l.codigo ?? null,
        categoria: l.categoria as CategoriaLector,
        prestamos: n(l.prestamos),
        conAtraso: n(l.tardios),
      })),
    };
  }

  private validarPeriodo(desde: string, hasta: string): void {
    const dias =
      (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
      86_400_000;
    let mensaje: string | null = null;
    if (dias < 0) {
      mensaje = 'La fecha inicial no puede ser posterior a la fecha final';
    } else if (dias > MAX_DIAS_INDICADORES) {
      mensaje = 'El periodo no puede superar los dos años';
    }
    if (mensaje) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: { desde: [mensaje] },
      });
    }
  }
}
