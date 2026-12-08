import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Repository } from 'typeorm';
import { LoginDto } from '../auth/dto/login.dto';
import { erroresDeFechasObra } from '../catalogo/obras.service';
import { CrearLectorDto } from '../lectores/dto/crear-lector.dto';
import { Lector } from '../lectores/entities/lector.entity';
import { LectoresService } from '../lectores/lectores.service';
import { FormatoDniValidator } from '../lectores/validacion/formato-dni.validator';
import { MorosidadService } from '../prestamos/morosidad.service';
import { ReglasPrestamoService } from '../prestamos/reglas-prestamo.service';
import { Rol } from '../usuarios/rol.enum';
import { PaginationQueryDto } from './dto/pagination-query.dto';
import {
  ErrorResponse,
  esFallaDeConexion,
  HttpExceptionFilter,
  MENSAJE_BD_NO_DISPONIBLE,
  traducirMensaje,
} from './filters/http-exception.filter';
import {
  CAMPO_NO_PERMITIDO,
  createValidationPipe,
} from './pipes/validation.pipe';

/**
 * Robustez ante entradas inesperadas (Lab 08, pruebas exploratorias D-18 a
 * D-24): cada caso reproduce un defecto encontrado y fija su corrección.
 */
describe('Robustez de la API', () => {
  const camposConError = async (clase: new () => object, datos: object) =>
    (await validate(plainToInstance(clase, datos))).map((e) => e.property);

  it('D-18: los mensajes de validación del login están en español', async () => {
    const errores = await validate(plainToInstance(LoginDto, {}));
    const mensajes = errores.flatMap((e) => Object.values(e.constraints ?? {}));
    expect(mensajes).toEqual(
      expect.arrayContaining([
        'El usuario es obligatorio',
        'La contraseña es obligatoria',
      ]),
    );
  });

  it('D-19: una página enorme se rechaza con 400 en lugar de desbordar el OFFSET (500)', async () => {
    expect(
      await camposConError(PaginationQueryDto, {
        page: '100000000000000000000',
      }),
    ).toEqual(['page']);
    expect(await camposConError(PaginationQueryDto, { page: '3' })).toEqual([]);
  });

  it('D-20: un campo no declarado se informa en español', async () => {
    const pipe = createValidationPipe();
    const error: unknown = await pipe
      .transform(
        { nombreUsuario: 'a', password: 'b', extra: 1 },
        { type: 'body', metatype: LoginDto },
      )
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(
      ((error as HttpException).getResponse() as { errors: object }).errors,
    ).toEqual({ extra: [CAMPO_NO_PERMITIDO] });
  });

  it('D-20: los mensajes de Nest y Express se traducen', () => {
    expect(traducirMensaje(400, 'Validation failed (uuid is expected)')).toBe(
      'El identificador no es válido',
    );
    expect(
      traducirMensaje(400, 'Unexpected token \'n\', "no" is not valid JSON'),
    ).toBe('El cuerpo de la solicitud no es un JSON válido');
    expect(traducirMensaje(413, 'request entity too large')).toBe(
      'La solicitud es demasiado grande',
    );
    expect(traducirMensaje(404, 'Cannot GET /nada')).toBe(
      'Recurso no encontrado',
    );
    expect(traducirMensaje(409, 'El préstamo ya fue devuelto')).toBe(
      'El préstamo ya fue devuelto',
    );
  });

  describe('D-21: fechas coherentes en el catálogo (HU-002)', () => {
    const ahora = new Date('2026-12-07T17:00:00Z');

    it('rechaza una publicación futura y una edición futura', () => {
      expect(erroresDeFechasObra('2099-01-01', 9999, ahora)).toEqual({
        fechaPublicacion: [
          'La fecha de publicación no puede ser posterior a hoy',
        ],
        anioEdicion: ['El año de edición no puede ser posterior a 2026'],
      });
    });

    it('rechaza una edición anterior al año de publicación', () => {
      expect(erroresDeFechasObra('2020-05-01', 1500, ahora)).toEqual({
        anioEdicion: [
          'El año de edición no puede ser anterior al año de publicación',
        ],
      });
    });

    it('acepta una obra publicada hoy y editada este año o después de publicarse', () => {
      expect(erroresDeFechasObra('2026-12-07', 2026, ahora)).toEqual({});
      expect(erroresDeFechasObra('2012-01-15', 2015, ahora)).toEqual({});
    });
  });

  describe('D-22 y D-23: datos del lector (HU-003)', () => {
    const valido = {
      dni: '12345678',
      nombres: "María José O'Neill",
      apellidos: 'Pérez-Ñahui',
      categoria: 'ESTUDIANTE',
      fechaNacimiento: '2000-01-01',
    };

    it('D-22: nombres con dígitos o símbolos se rechazan; tildes, ñ, apóstrofo y guion se aceptan', async () => {
      expect(await camposConError(CrearLectorDto, valido)).toEqual([]);
      expect(
        await camposConError(CrearLectorDto, {
          ...valido,
          nombres: '123',
          apellidos: '$$$',
        }),
      ).toEqual(['nombres', 'apellidos']);
    });

    const servicio = () =>
      new LectoresService(
        {
          existsBy: jest.fn().mockResolvedValue(false),
        } as unknown as Repository<Lector>,
        new FormatoDniValidator(),
        {} as MorosidadService,
        {} as ReglasPrestamoService,
      );
    const usuario = { id: 'u', nombreUsuario: 'b', rol: Rol.BIBLIOTECARIO };
    const errores = async (dto: object) => {
      const e: unknown = await servicio()
        .crear(dto as CrearLectorDto, usuario, new Date('2026-12-07'))
        .catch((x: unknown) => x);
      return ((e as HttpException).getResponse() as { errors: object }).errors;
    };

    it('D-22: una fecha de nacimiento anterior a 1900 se rechaza', async () => {
      expect(
        await errores({ ...valido, fechaNacimiento: '1850-01-01' }),
      ).toEqual({
        fechaNacimiento: [
          'La fecha de nacimiento no puede ser anterior a 1900',
        ],
      });
    });

    it('D-23: el apoderado no puede tener el mismo DNI que el menor (RN-09)', async () => {
      expect(
        await errores({
          ...valido,
          fechaNacimiento: '2015-01-01',
          apoderadoDni: '12345678',
          apoderadoNombre: 'Rosa',
          consentimientoApoderado: true,
        }),
      ).toEqual({
        apoderadoDni: [
          'El DNI del apoderado debe ser distinto del DNI del lector',
        ],
      });
    });
  });
});

describe('CP-17: base de datos no disponible', () => {
  const responder = (exception: unknown) => {
    const json = jest.fn<void, [ErrorResponse]>();
    const status = jest.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'GET', url: '/prestamos' }),
      }),
    } as unknown as ArgumentsHost;
    new HttpExceptionFilter().catch(exception, host);
    return { status, cuerpo: json.mock.calls[0][0] };
  };

  it('una conexión rechazada responde 503 con un mensaje claro en lugar de 500', () => {
    const error = Object.assign(new Error('connect ECONNREFUSED'), {
      code: 'ECONNREFUSED',
    });
    const { status, cuerpo } = responder(error);
    expect(status).toHaveBeenCalledWith(503);
    expect(cuerpo.message).toBe(MENSAJE_BD_NO_DISPONIBLE);
  });

  it('reconoce los códigos de PostgreSQL y el cierre de la conexión', () => {
    expect(
      esFallaDeConexion(
        Object.assign(new Error('x'), { driverError: { code: '57P01' } }),
      ),
    ).toBe(true);
    expect(
      esFallaDeConexion(new Error('Connection terminated unexpectedly')),
    ).toBe(true);
    expect(esFallaDeConexion(new Error('otro error'))).toBe(false);
    expect(esFallaDeConexion('texto')).toBe(false);
  });

  it('el health traduce su 503', () => {
    expect(traducirMensaje(503, 'Service Unavailable Exception')).toBe(
      MENSAJE_BD_NO_DISPONIBLE,
    );
  });

  it('un 429 por exceso de intentos se informa como Too Many Requests', () => {
    const { status, cuerpo } = responder(
      new HttpException('Demasiados intentos', 429),
    );
    expect(status).toHaveBeenCalledWith(429);
    expect(cuerpo.error).toBe('Too Many Requests');
  });
});
