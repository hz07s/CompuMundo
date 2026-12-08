import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, In, Repository } from 'typeorm';
import type { UsuarioAutenticado } from '../auth/auth.types';
import { hoyEnLima } from '../prestamos/dias-habiles.service';
import { CodigoEjemplarService } from './codigo-ejemplar.service';
import { ActualizarObraDto } from './dto/actualizar-obra.dto';
import { ConsultarObrasDto } from './dto/consultar-obras.dto';
import { CantidadEjemplaresDto, CrearObraDto } from './dto/crear-obra.dto';
import {
  FilaEjemplarExportado,
  FilaObraExportada,
} from './exportacion-catalogo';
import {
  ObraDetalleDto,
  ObraResumenDto,
  ObrasPaginadasDto,
} from './dto/obra-response.dto';
import { Ejemplar, EstadoEjemplar } from './entities/ejemplar.entity';
import { Obra } from './entities/obra.entity';

/**
 * HU-002 · Coherencia de las fechas de la obra respecto de hoy en Lima: la
 * publicación no puede ser futura y la edición no puede ser futura ni
 * anterior al año de publicación. Devuelve los errores agrupados por campo.
 */
export function erroresDeFechasObra(
  fechaPublicacion: string,
  anioEdicion: number,
  ahora: Date = new Date(),
): Record<string, string[]> {
  const hoy = hoyEnLima(ahora);
  const anioActual = Number(hoy.slice(0, 4));
  const errores: Record<string, string[]> = {};
  if (fechaPublicacion > hoy) {
    errores.fechaPublicacion = [
      'La fecha de publicación no puede ser posterior a hoy',
    ];
  }
  if (anioEdicion > anioActual) {
    errores.anioEdicion = [
      `El año de edición no puede ser posterior a ${anioActual}`,
    ];
  } else if (anioEdicion < Number(fechaPublicacion.slice(0, 4))) {
    errores.anioEdicion = [
      'El año de edición no puede ser anterior al año de publicación',
    ];
  }
  return errores;
}

/** Minúsculas y sin tildes, en SQL, para buscar «rios» y encontrar «Ríos». */
const SIN_TILDES = (expr: string) =>
  `translate(lower(${expr}), 'áéíóúüñàèìòù', 'aeiouunaeiou')`;

function sinTildes(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Escapa los comodines de LIKE para que la búsqueda sea literal. */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

interface Conteo {
  total: number;
  disponibles: number;
}

@Injectable()
export class ObrasService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Obra) private readonly obras: Repository<Obra>,
    @InjectRepository(Ejemplar)
    private readonly ejemplares: Repository<Ejemplar>,
    private readonly codigos: CodigoEjemplarService,
  ) {}

  /** HU-002 #1: crea la obra y sus N ejemplares en una sola transacción. */
  async crear(
    dto: CrearObraDto,
    usuario: UsuarioAutenticado,
    ahora: Date = new Date(),
  ): Promise<ObraDetalleDto> {
    const errores = erroresDeFechasObra(
      dto.fechaPublicacion,
      dto.anioEdicion,
      ahora,
    );
    if (Object.keys(errores).length) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: errores,
      });
    }
    const id = await this.dataSource.transaction(async (manager) => {
      const { titulo, categoria, autores, fechaPublicacion, anioEdicion } = dto;
      const obra = await manager.save(
        manager.create(Obra, {
          titulo,
          categoria,
          autores,
          fechaPublicacion,
          volumen: dto.volumen ?? null,
          anioEdicion,
          creadoPor: usuario.id,
          actualizadoPor: usuario.id,
        }),
      );
      await this.crearEjemplares(manager, obra.id, dto.cantidad, usuario.id);
      return obra.id;
    });
    return this.detalle(id);
  }

  /** Agrega ejemplares a una obra existente y activa. */
  async agregarEjemplares(
    obraId: string,
    { cantidad }: CantidadEjemplaresDto,
    usuario: UsuarioAutenticado,
  ): Promise<ObraDetalleDto> {
    await this.dataSource.transaction(async (manager) => {
      const existe = await manager.existsBy(Obra, { id: obraId, activo: true });
      if (!existe) throw new NotFoundException('Obra no encontrada');
      await this.crearEjemplares(manager, obraId, cantidad, usuario.id);
      await manager.update(Obra, obraId, { actualizadoPor: usuario.id });
    });
    return this.detalle(obraId);
  }

  /**
   * Listado con búsqueda (título, autor, categoría o código de ejemplar, sin
   * distinguir tildes ni mayúsculas) y filtro exacto por categoría.
   */
  async listar({
    page,
    limit,
    skip,
    q,
    categoria,
  }: ConsultarObrasDto): Promise<ObrasPaginadasDto> {
    const consulta = this.obras
      .createQueryBuilder('o')
      .where('o.activo = true');
    if (categoria) consulta.andWhere('o.categoria = :categoria', { categoria });
    if (q) {
      const patron = `%${escaparLike(sinTildes(q))}%`;
      consulta.andWhere(
        new Brackets((w) =>
          w
            .where(`${SIN_TILDES('o.titulo')} LIKE :patron`)
            .orWhere(
              `${SIN_TILDES("array_to_string(o.autores, ' ')")} LIKE :patron`,
            )
            .orWhere(`${SIN_TILDES('o.categoria')} LIKE :patron`)
            .orWhere(
              'EXISTS (SELECT 1 FROM ejemplares e WHERE e.obra_id = o.id AND e.activo AND e.codigo = :codigo)',
            ),
        ),
        { patron, codigo: q.toUpperCase() },
      );
    }
    const [obras, total] = await consulta
      .orderBy('o.creado_en', 'DESC')
      .addOrderBy('o.id', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    const conteos = await this.contarEjemplares(obras.map((o) => o.id));
    return {
      data: obras.map((obra) => this.aResumen(obra, conteos.get(obra.id))),
      total,
      page,
      limit,
    };
  }

  /** Categorías en uso, para elegir en vez de escribir (evita «Matematica» y «Matemáticas»). */
  async categorias(): Promise<string[]> {
    const filas = await this.obras
      .createQueryBuilder('o')
      .select('DISTINCT o.categoria', 'categoria')
      .where('o.activo = true')
      .orderBy('o.categoria')
      .getRawMany<{ categoria: string }>();
    return filas.map((f) => f.categoria);
  }

  /** Corrige los datos de una obra; registra quién la modificó (RF-16). */
  async actualizar(
    id: string,
    dto: ActualizarObraDto,
    usuario: UsuarioAutenticado,
    ahora: Date = new Date(),
  ): Promise<ObraDetalleDto> {
    const obra = await this.obras.findOneBy({ id, activo: true });
    if (!obra) throw new NotFoundException('Obra no encontrada');
    const fechaPublicacion = dto.fechaPublicacion ?? obra.fechaPublicacion;
    const anioEdicion = dto.anioEdicion ?? obra.anioEdicion;
    const errores = erroresDeFechasObra(fechaPublicacion, anioEdicion, ahora);
    if (Object.keys(errores).length) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: errores,
      });
    }
    await this.obras.update(id, {
      ...(dto.titulo !== undefined && { titulo: dto.titulo }),
      ...(dto.categoria !== undefined && { categoria: dto.categoria }),
      ...(dto.autores !== undefined && { autores: dto.autores }),
      ...(dto.volumen !== undefined && { volumen: dto.volumen ?? null }),
      fechaPublicacion,
      anioEdicion,
      actualizadoPor: usuario.id,
    });
    return this.detalle(id);
  }

  /**
   * Baja lógica de un ejemplar perdido o deteriorado (RNF-07). Un ejemplar
   * prestado no se da de baja: primero se registra su devolución.
   */
  async darDeBajaEjemplar(
    obraId: string,
    ejemplarId: string,
    usuario: UsuarioAutenticado,
  ): Promise<ObraDetalleDto> {
    const ejemplar = await this.ejemplares.findOneBy({
      id: ejemplarId,
      obraId,
      activo: true,
    });
    if (!ejemplar) throw new NotFoundException('Ejemplar no encontrado');
    if (ejemplar.estado === EstadoEjemplar.PRESTADO) {
      throw new ConflictException(
        `El ejemplar ${ejemplar.codigo} está prestado. Registre su devolución antes de darlo de baja`,
      );
    }
    await this.ejemplares.update(ejemplarId, {
      activo: false,
      actualizadoPor: usuario.id,
    });
    return this.detalle(obraId);
  }

  /** Datos del catálogo activo para la exportación a Excel. */
  async datosExportacion(): Promise<{
    obras: FilaObraExportada[];
    ejemplares: FilaEjemplarExportado[];
  }> {
    const obras = await this.obras.find({
      where: { activo: true },
      order: { titulo: 'ASC', volumen: 'ASC' },
    });
    const conteos = await this.contarEjemplares(obras.map((o) => o.id));
    const ejemplares = await this.ejemplares.find({
      where: { activo: true, obra: { activo: true } },
      relations: { obra: true },
      order: { codigo: 'ASC' },
    });
    return {
      obras: obras.map((o) => ({
        titulo: o.titulo,
        autores: o.autores,
        categoria: o.categoria,
        fechaPublicacion: o.fechaPublicacion,
        anioEdicion: o.anioEdicion,
        volumen: o.volumen,
        total: conteos.get(o.id)?.total ?? 0,
        disponibles: conteos.get(o.id)?.disponibles ?? 0,
      })),
      ejemplares: ejemplares.map((e) => ({
        codigo: e.codigo,
        titulo: e.obra?.titulo ?? '',
        volumen: e.obra?.volumen ?? null,
        categoria: e.obra?.categoria ?? '',
        estado: e.estado,
        alta: e.creadoEn,
      })),
    };
  }

  async detalle(id: string): Promise<ObraDetalleDto> {
    const obra = await this.obras.findOneBy({ id, activo: true });
    if (!obra) throw new NotFoundException('Obra no encontrada');

    const [conteos, ejemplares] = await Promise.all([
      this.contarEjemplares([id]),
      this.ejemplares.find({
        where: { obraId: id, activo: true },
        order: { codigo: 'ASC' },
      }),
    ]);
    return {
      ...this.aResumen(obra, conteos.get(id)),
      ejemplares: ejemplares.map(({ id, codigo, estado }) => ({
        id,
        codigo,
        estado,
      })),
    };
  }

  private async crearEjemplares(
    manager: EntityManager,
    obraId: string,
    cantidad: number,
    usuarioId: string,
  ): Promise<void> {
    const codigos = await this.codigos.reservar(manager, cantidad);
    await manager.insert(
      Ejemplar,
      codigos.map((codigo) => ({
        obraId,
        codigo,
        creadoPor: usuarioId,
        actualizadoPor: usuarioId,
      })),
    );
  }

  /** Ejemplares activos y disponibles por obra. La disponibilidad no se guarda: se cuenta. */
  private async contarEjemplares(
    obraIds: string[],
  ): Promise<Map<string, Conteo>> {
    if (!obraIds.length) return new Map();

    const filas = await this.ejemplares
      .createQueryBuilder('e')
      .select('e.obra_id', 'obraId')
      .addSelect('COUNT(*)', 'total')
      .addSelect(
        'COUNT(*) FILTER (WHERE e.estado = :disponible)',
        'disponibles',
      )
      .where({ obraId: In(obraIds), activo: true })
      .setParameter('disponible', EstadoEjemplar.DISPONIBLE)
      .groupBy('e.obra_id')
      .getRawMany<{ obraId: string; total: string; disponibles: string }>();

    return new Map(
      filas.map((f) => [
        f.obraId,
        { total: Number(f.total), disponibles: Number(f.disponibles) },
      ]),
    );
  }

  private aResumen(obra: Obra, conteo?: Conteo): ObraResumenDto {
    return {
      id: obra.id,
      titulo: obra.titulo,
      categoria: obra.categoria,
      autores: obra.autores,
      fechaPublicacion: obra.fechaPublicacion,
      volumen: obra.volumen,
      anioEdicion: obra.anioEdicion,
      totalEjemplares: conteo?.total ?? 0,
      disponibilidad: conteo?.disponibles ?? 0,
      creadoEn: obra.creadoEn,
    };
  }
}
