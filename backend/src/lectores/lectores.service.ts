import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, QueryFailedError, Repository } from 'typeorm';
import type { UsuarioAutenticado } from '../auth/auth.types';
import { enmascararDni } from '../common/utils/dni';
import { MorosidadService } from '../prestamos/morosidad.service';
import { ReglasPrestamoService } from '../prestamos/reglas-prestamo.service';
import { ActualizarLectorDto } from './dto/actualizar-lector.dto';
import {
  ConsultarLectoresDto,
  LectoresPaginadosDto,
} from './dto/consultar-lectores.dto';
import { CrearLectorDto } from './dto/crear-lector.dto';
import { LectorResponseDto } from './dto/lector-response.dto';
import { LectorVerificacionDto } from './dto/verificar-lector.dto';
import { esAnteriorAlMinimo, esFechaFutura, esMenorDeEdad } from './edad';
import { Lector } from './entities/lector.entity';
import { DNI_VALIDATOR } from './validacion/dni-validator.interface';
import type { IDniValidator } from './validacion/dni-validator.interface';

const MENSAJE_FORMATO_DNI = 'El DNI debe tener exactamente 8 dígitos numéricos';
const UNIQUE_VIOLATION = '23505';
export const MENSAJE_DNI_DUPLICADO = 'El DNI ya está registrado';
const CON_TILDE = 'áéíóúüñÁÉÍÓÚÜÑ';
const SIN_TILDE = 'aeiouunAEIOUUN';

/** Escapa los comodines de LIKE para que la búsqueda sea literal. */
function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

type ErroresCampo = Record<string, string[]>;

@Injectable()
export class LectoresService {
  constructor(
    @InjectRepository(Lector) private readonly lectores: Repository<Lector>,
    // Solo la interfaz: la validación puede reemplazarse sin tocar el servicio (RNF-11).
    @Inject(DNI_VALIDATOR) private readonly dniValidator: IDniValidator,
    private readonly morosidad: MorosidadService,
    private readonly reglasPrestamo: ReglasPrestamoService,
  ) {}

  /** HU-003: alta de lector con validación de DNI y reglas de menores (RN-03, RN-09). */
  async crear(
    dto: CrearLectorDto,
    usuario: UsuarioAutenticado,
    hoy: Date = new Date(),
  ): Promise<LectorResponseDto> {
    const menor = esMenorDeEdad(dto.fechaNacimiento, hoy);
    const errores = await this.validar(dto, menor, hoy);
    if (Object.keys(errores).length) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: errores,
      });
    }

    if (await this.lectores.existsBy({ dni: dto.dni })) {
      throw new ConflictException(MENSAJE_DNI_DUPLICADO);
    }

    try {
      const lector = await this.lectores.save(
        this.lectores.create({
          dni: dto.dni,
          nombres: dto.nombres,
          apellidos: dto.apellidos,
          categoria: dto.categoria,
          fechaNacimiento: dto.fechaNacimiento,
          apoderadoDni: menor ? (dto.apoderadoDni ?? null) : null,
          apoderadoNombre: menor ? (dto.apoderadoNombre ?? null) : null,
          consentimientoApoderado: menor
            ? dto.consentimientoApoderado === true
            : false,
          creadoPor: usuario.id,
          actualizadoPor: usuario.id,
        }),
      );
      return this.aRespuesta(lector, menor, usuario.nombreUsuario);
    } catch (error) {
      // Carrera entre dos altas con el mismo DNI: la restricción UNIQUE decide.
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string } | undefined)?.code ===
          UNIQUE_VIOLATION
      ) {
        throw new ConflictException(MENSAJE_DNI_DUPLICADO);
      }
      throw error;
    }
  }

  /**
   * Pantalla de verificación presencial del préstamo (HU-007 #2, #3): el único
   * contexto que devuelve el DNI del lector completo. El del apoderado va enmascarado.
   */
  async verificar(
    dni: string,
    hoy: Date = new Date(),
  ): Promise<LectorVerificacionDto> {
    if (!(await this.dniValidator.validar(dni))) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: { dni: [MENSAJE_FORMATO_DNI] },
      });
    }
    const lector = await this.lectores.findOneBy({ dni, activo: true });
    if (!lector) {
      throw new NotFoundException(
        'El lector no está registrado. Debe registrarlo primero',
      );
    }
    const [morosidad, tienePrestamoActivo] = await Promise.all([
      this.morosidad.evaluar(lector.id),
      this.reglasPrestamo.tienePrestamoActivo(lector.id),
    ]);
    return {
      id: lector.id,
      dni: lector.dni,
      nombres: lector.nombres,
      apellidos: lector.apellidos,
      categoria: lector.categoria,
      esMenor: esMenorDeEdad(lector.fechaNacimiento, hoy),
      apoderadoNombre: lector.apoderadoNombre,
      apoderadoDni: lector.apoderadoDni
        ? enmascararDni(lector.apoderadoDni)
        : null,
      activo: lector.activo,
      tienePrestamoActivo,
      morosidad,
    };
  }

  /**
   * HU-009 · Lista los lectores activos, por apellidos y nombres, con filtros
   * opcionales. El DNI sale enmascarado (RNF-02): se puede buscar por el DNI
   * completo o por sus últimos 4 dígitos, pero nunca se devuelve completo.
   */
  async listar(
    { q, categoria, page, limit, skip }: ConsultarLectoresDto,
    hoy: Date = new Date(),
  ): Promise<LectoresPaginadosDto> {
    const consulta = this.lectores
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.actualizador', 'actualizador')
      .where('l.activo = true');
    if (categoria) consulta.andWhere('l.categoria = :categoria', { categoria });
    if (q) {
      if (/^\d{8}$/.test(q)) {
        consulta.andWhere('l.dni = :dni', { dni: q });
      } else if (/^\d{4}$/.test(q)) {
        consulta.andWhere('right(l.dni, 4) = :fin', { fin: q });
      } else {
        // Cada palabra debe aparecer en nombres o apellidos, sin importar tildes.
        q.split(/\s+/).forEach((palabra, i) => {
          const parametro = `p${i}`;
          consulta.andWhere(
            new Brackets((w) =>
              w
                .where(
                  `translate(lower(l.nombres), :conTilde, :sinTilde) LIKE translate(lower(:${parametro}), :conTilde, :sinTilde)`,
                )
                .orWhere(
                  `translate(lower(l.apellidos), :conTilde, :sinTilde) LIKE translate(lower(:${parametro}), :conTilde, :sinTilde)`,
                ),
            ),
            { [parametro]: `%${escaparLike(palabra)}%` },
          );
        });
        consulta.setParameters({ conTilde: CON_TILDE, sinTilde: SIN_TILDE });
      }
    }
    const [lectores, total] = await consulta
      .orderBy('l.apellidos', 'ASC')
      .addOrderBy('l.nombres', 'ASC')
      .addOrderBy('l.id', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();
    return {
      data: lectores.map((l) =>
        this.aRespuesta(l, esMenorDeEdad(l.fechaNacimiento, hoy)),
      ),
      total,
      page,
      limit,
    };
  }

  /**
   * HU-011 · Edita un lector y deja en auditoría quién y cuándo (RF-16, DoD-7).
   * Las reglas del alta se validan sobre el resultado final: si con la nueva
   * fecha de nacimiento el lector es menor, se exigen apoderado y
   * consentimiento (RN-09); si es mayor, los datos del apoderado se limpian.
   */
  async actualizar(
    id: string,
    dto: ActualizarLectorDto,
    usuario: UsuarioAutenticado,
    hoy: Date = new Date(),
  ): Promise<LectorResponseDto> {
    const lector = await this.lectores.findOneBy({ id, activo: true });
    if (!lector) throw new NotFoundException('Lector no encontrado');

    const final: CrearLectorDto = {
      dni: dto.dni ?? lector.dni,
      nombres: dto.nombres ?? lector.nombres,
      apellidos: dto.apellidos ?? lector.apellidos,
      categoria: dto.categoria ?? lector.categoria,
      fechaNacimiento: dto.fechaNacimiento ?? lector.fechaNacimiento,
      apoderadoDni: dto.apoderadoDni ?? lector.apoderadoDni ?? undefined,
      apoderadoNombre:
        dto.apoderadoNombre ?? lector.apoderadoNombre ?? undefined,
      consentimientoApoderado:
        dto.consentimientoApoderado ?? lector.consentimientoApoderado,
    };
    const menor = esMenorDeEdad(final.fechaNacimiento, hoy);
    const errores = await this.validar(final, menor, hoy);
    if (Object.keys(errores).length) {
      throw new BadRequestException({
        error: 'Bad Request',
        message: 'Datos inválidos',
        errors: errores,
      });
    }
    if (
      final.dni !== lector.dni &&
      (await this.lectores.existsBy({ dni: final.dni }))
    ) {
      throw new ConflictException(MENSAJE_DNI_DUPLICADO);
    }
    Object.assign(lector, {
      dni: final.dni,
      nombres: final.nombres,
      apellidos: final.apellidos,
      categoria: final.categoria,
      fechaNacimiento: final.fechaNacimiento,
      apoderadoDni: menor ? (final.apoderadoDni ?? null) : null,
      apoderadoNombre: menor ? (final.apoderadoNombre ?? null) : null,
      consentimientoApoderado: menor
        ? final.consentimientoApoderado === true
        : false,
      actualizadoPor: usuario.id,
    });
    try {
      const guardado = await this.lectores.save(lector);
      return this.aRespuesta(
        { ...guardado, actualizador: null },
        menor,
        usuario.nombreUsuario,
      );
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string } | undefined)?.code ===
          UNIQUE_VIOLATION
      ) {
        throw new ConflictException(MENSAJE_DNI_DUPLICADO);
      }
      throw error;
    }
  }

  private async validar(
    dto: CrearLectorDto,
    menor: boolean,
    hoy: Date,
  ): Promise<ErroresCampo> {
    const errores: ErroresCampo = {};
    const agregar = (campo: string, mensaje: string) => {
      (errores[campo] ??= []).push(mensaje);
    };

    if (!(await this.dniValidator.validar(dto.dni))) {
      agregar('dni', MENSAJE_FORMATO_DNI);
    }
    if (esFechaFutura(dto.fechaNacimiento, hoy)) {
      agregar(
        'fechaNacimiento',
        'La fecha de nacimiento no puede ser posterior a hoy',
      );
    } else if (esAnteriorAlMinimo(dto.fechaNacimiento)) {
      agregar(
        'fechaNacimiento',
        'La fecha de nacimiento no puede ser anterior a 1900',
      );
    }

    if (menor) {
      // RN-09: sin apoderado y consentimiento no se completa el alta.
      if (!dto.apoderadoDni) {
        agregar('apoderadoDni', 'El DNI del apoderado es obligatorio');
      } else if (!(await this.dniValidator.validar(dto.apoderadoDni))) {
        agregar('apoderadoDni', MENSAJE_FORMATO_DNI);
      } else if (dto.apoderadoDni === dto.dni) {
        agregar(
          'apoderadoDni',
          'El DNI del apoderado debe ser distinto del DNI del lector',
        );
      }
      if (!dto.apoderadoNombre) {
        agregar('apoderadoNombre', 'El nombre del apoderado es obligatorio');
      }
      if (dto.consentimientoApoderado !== true) {
        agregar(
          'consentimientoApoderado',
          'El consentimiento firmado del apoderado es obligatorio',
        );
      }
    }
    return errores;
  }

  private aRespuesta(
    lector: Lector,
    esMenor: boolean,
    actualizadoPorNombre?: string,
  ): LectorResponseDto {
    return {
      id: lector.id,
      dni: enmascararDni(lector.dni),
      nombres: lector.nombres,
      apellidos: lector.apellidos,
      categoria: lector.categoria,
      fechaNacimiento: lector.fechaNacimiento,
      esMenor,
      apoderadoNombre: lector.apoderadoNombre,
      apoderadoDni: lector.apoderadoDni
        ? enmascararDni(lector.apoderadoDni)
        : null,
      consentimientoApoderado: lector.consentimientoApoderado,
      activo: lector.activo,
      creadoEn: lector.creadoEn,
      actualizadoEn: lector.actualizadoEn,
      actualizadoPor:
        actualizadoPorNombre ?? lector.actualizador?.nombreUsuario ?? null,
    };
  }
}
