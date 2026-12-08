import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { enmascararDni } from '../common/utils/dni';
import { hoyEnLima } from './dias-habiles.service';
import {
  ConsultarPrestamosDto,
  PrestamoListadoDto,
  PrestamosPaginadosDto,
} from './dto/consultar-prestamos.dto';
import { EstadoPrestamo, Prestamo } from './entities/prestamo.entity';
import { VencidosService } from './vencidos.service';

const MS_POR_DIA = 86_400_000;
/** Tope de filas de la exportación (un año escolar tiene ~1 000 préstamos). */
export const MAX_FILAS_EXPORTACION = 50_000;

function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
      MS_POR_DIA,
  );
}

/** Escapa los comodines de LIKE para que la búsqueda sea literal. */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * HU-008 · Consulta y filtro de préstamos (RF-05). Antes de consultar marca
 * los vencidos (RN-06b) para que el estado mostrado esté al día, igual que el
 * reporte de morosidad. El DNI del lector sale siempre enmascarado (RNF-02).
 */
@Injectable()
export class ConsultaPrestamosService {
  constructor(
    @InjectRepository(Prestamo)
    private readonly prestamos: Repository<Prestamo>,
    private readonly vencidos: VencidosService,
  ) {}

  async consultar(
    { estado, q, desde, hasta, page, limit, skip }: ConsultarPrestamosDto,
    ahora: Date = new Date(),
  ): Promise<PrestamosPaginadosDto> {
    this.validarRango(desde, hasta);
    await this.vencidos.marcar(ahora);
    const hoy = hoyEnLima(ahora);
    const [prestamos, total] = await this.construirConsulta({
      estado,
      q,
      desde,
      hasta,
    })
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      data: prestamos.map((p) => this.aListado(p, hoy)),
      total,
      page,
      limit,
    };
  }

  /**
   * Todos los préstamos que cumplen los filtros, para exportarlos a Excel.
   * Mismo orden y mismos datos que la consulta en pantalla.
   */
  async exportar(
    filtros: Pick<ConsultarPrestamosDto, 'estado' | 'q' | 'desde' | 'hasta'>,
    ahora: Date = new Date(),
  ): Promise<PrestamoListadoDto[]> {
    this.validarRango(filtros.desde, filtros.hasta);
    await this.vencidos.marcar(ahora);
    const hoy = hoyEnLima(ahora);
    const prestamos = await this.construirConsulta(filtros)
      .take(MAX_FILAS_EXPORTACION)
      .getMany();
    return prestamos.map((p) => this.aListado(p, hoy));
  }

  private construirConsulta({
    estado,
    q,
    desde,
    hasta,
  }: Pick<ConsultarPrestamosDto, 'estado' | 'q' | 'desde' | 'hasta'>) {
    const consulta = this.prestamos
      .createQueryBuilder('p')
      .innerJoinAndSelect('p.ejemplar', 'e')
      .innerJoinAndSelect('e.obra', 'o')
      .innerJoinAndSelect('p.lector', 'l')
      .leftJoinAndSelect('p.creador', 'c');
    if (estado) consulta.andWhere('p.estado = :estado', { estado });
    if (desde) consulta.andWhere('p.fecha_prestamo >= :desde', { desde });
    if (hasta) consulta.andWhere('p.fecha_prestamo <= :hasta', { hasta });
    if (q) {
      if (/^\d{4}$/.test(q)) {
        consulta.andWhere('right(l.dni, 4) = :fin', { fin: q });
      } else {
        const patron = `%${escaparLike(q.toLowerCase())}%`;
        consulta.andWhere(
          new Brackets((w) =>
            w
              .where('lower(e.codigo) LIKE :patron')
              .orWhere('lower(o.titulo) LIKE :patron')
              .orWhere("lower(l.nombres || ' ' || l.apellidos) LIKE :patron"),
          ),
          { patron },
        );
      }
    }
    return consulta
      .orderBy('p.fecha_prestamo', 'DESC')
      .addOrderBy('p.creado_en', 'DESC')
      .addOrderBy('p.id', 'ASC');
  }

  private validarRango(desde?: string, hasta?: string): void {
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: {
          hasta: ['La fecha final no puede ser anterior a la fecha inicial'],
        },
      });
    }
  }

  private aListado(p: Prestamo, hoy: string): PrestamoListadoDto {
    const finAtraso =
      p.estado === EstadoPrestamo.DEVUELTO ? p.fechaDevuelto : hoy;
    return {
      id: p.id,
      estado: p.estado,
      fechaPrestamo: p.fechaPrestamo,
      fechaDevolucion: p.fechaDevolucion,
      fechaDevuelto: p.fechaDevuelto,
      diasAtraso: finAtraso
        ? Math.max(0, diasEntre(p.fechaDevolucion, finAtraso))
        : 0,
      justificacion: p.justificacion,
      ejemplar: {
        codigo: p.ejemplar?.codigo ?? '',
        titulo: p.ejemplar?.obra?.titulo ?? '',
      },
      lector: {
        nombres: p.lector?.nombres ?? '',
        apellidos: p.lector?.apellidos ?? '',
        dni: enmascararDni(p.lector?.dni ?? ''),
      },
      registradoPor: p.creador?.nombreUsuario ?? null,
    };
  }
}
