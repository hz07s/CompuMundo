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
    if (desde && hasta && desde > hasta) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: {
          hasta: ['La fecha final no puede ser anterior a la fecha inicial'],
        },
      });
    }
    await this.vencidos.marcar(ahora);
    const hoy = hoyEnLima(ahora);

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
    const [prestamos, total] = await consulta
      .orderBy('p.fecha_prestamo', 'DESC')
      .addOrderBy('p.creado_en', 'DESC')
      .addOrderBy('p.id', 'ASC')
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
