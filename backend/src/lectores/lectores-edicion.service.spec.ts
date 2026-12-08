import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError, Repository } from 'typeorm';
import { MorosidadService } from '../prestamos/morosidad.service';
import { ReglasPrestamoService } from '../prestamos/reglas-prestamo.service';
import { Rol } from '../usuarios/rol.enum';
import { CategoriaLector, Lector } from './entities/lector.entity';
import { LectoresService } from './lectores.service';
import { FormatoDniValidator } from './validacion/formato-dni.validator';

/**
 * HU-009 · Consultar y filtrar lectores, y HU-011 · Editar lector con
 * auditoría. Los escenarios llevan su identificador en el nombre.
 */
describe('LectoresService · consulta (HU-009) y edición (HU-011)', () => {
  const hoy = new Date('2026-11-05T12:00:00Z');
  const usuario = {
    id: 'u-2',
    nombreUsuario: 'biblio2',
    rol: Rol.BIBLIOTECARIO,
  };

  const existente = (): Lector => ({
    id: 'l-1',
    dni: '12345678',
    codigo: null,
    escuela: null,
    nombres: 'Ana',
    apellidos: 'Quispe',
    categoria: CategoriaLector.ESTUDIANTE,
    fechaNacimiento: '2000-05-10',
    apoderadoDni: null,
    apoderadoNombre: null,
    consentimientoApoderado: false,
    activo: true,
    creadoEn: hoy,
    actualizadoEn: hoy,
    creadoPor: 'u-1',
    actualizadoPor: 'u-1',
  });

  let repo: {
    findOneBy: jest.Mock;
    existsBy: jest.Mock;
    save: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let qb: Record<string, jest.Mock>;
  let service: LectoresService;

  const erroresDe = async (promesa: Promise<unknown>) => {
    const error: unknown = await promesa.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    return (
      (error as BadRequestException).getResponse() as {
        errors: Record<string, string[]>;
      }
    ).errors;
  };

  beforeEach(() => {
    qb = {};
    for (const m of [
      'leftJoinAndSelect',
      'where',
      'andWhere',
      'setParameters',
      'orderBy',
      'addOrderBy',
      'skip',
      'take',
    ]) {
      qb[m] = jest.fn(() => qb);
    }
    qb.getManyAndCount = jest
      .fn()
      .mockResolvedValue([
        [{ ...existente(), actualizador: { nombreUsuario: 'biblio1' } }],
        1,
      ]);
    repo = {
      findOneBy: jest.fn().mockResolvedValue(existente()),
      existsBy: jest.fn().mockResolvedValue(false),
      save: jest.fn((l: Lector) =>
        Promise.resolve({ ...l, actualizadoEn: new Date('2026-11-06') }),
      ),
      createQueryBuilder: jest.fn(() => qb),
    };
    service = new LectoresService(
      repo as unknown as Repository<Lector>,
      new FormatoDniValidator(),
      {} as MorosidadService,
      {} as ReglasPrestamoService,
    );
  });

  describe('HU-009 consulta', () => {
    const base = { page: 1, limit: 20, skip: 0 };

    it('HU-009 #1: lista solo lectores activos con el DNI enmascarado y el último usuario que los modificó', async () => {
      const r = await service.listar(base, hoy);

      expect(qb.where).toHaveBeenCalledWith('l.activo = true');
      expect(r).toMatchObject({ total: 1, page: 1, limit: 20 });
      expect(r.data[0]).toMatchObject({
        dni: '****5678',
        esMenor: false,
        actualizadoPor: 'biblio1',
      });
    });

    it('HU-009 #2: filtra por categoría', async () => {
      await service.listar(
        { ...base, categoria: CategoriaLector.DOCENTE },
        hoy,
      );
      expect(qb.andWhere).toHaveBeenCalledWith('l.categoria = :categoria', {
        categoria: CategoriaLector.DOCENTE,
      });
    });

    it('HU-009 #3: 8 dígitos buscan el DNI exacto y 4 dígitos su final', async () => {
      await service.listar({ ...base, q: '12345678' }, hoy);
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(l.dni = :dni OR l.codigo = :dni)',
        {
          dni: '12345678',
        },
      );
      await service.listar({ ...base, q: '5678' }, hoy);
      expect(qb.andWhere).toHaveBeenCalledWith('right(l.dni, 4) = :fin', {
        fin: '5678',
      });
    });

    it('HU-009 #4: el texto busca cada palabra en nombres o apellidos y escapa los comodines', async () => {
      await service.listar({ ...base, q: 'ana 50%_' }, hoy);
      const parametros = qb.andWhere.mock.calls.map(
        (c: unknown[]) => c[1] as Record<string, string>,
      );
      expect(parametros).toEqual([{ p0: '%ana%' }, { p1: '%50\\%\\_%' }]);
      expect(qb.setParameters).toHaveBeenCalledWith(
        expect.objectContaining({ conTilde: expect.any(String) as string }),
      );
    });
  });

  describe('HU-011 edición', () => {
    it('HU-011 #1: cambia solo los campos enviados y registra al usuario responsable', async () => {
      const r = await service.actualizar(
        'l-1',
        { nombres: 'Ana Lucía', categoria: CategoriaLector.DOCENTE },
        usuario,
        hoy,
      );

      expect(repo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          nombres: 'Ana Lucía',
          apellidos: 'Quispe',
          categoria: CategoriaLector.DOCENTE,
          actualizadoPor: 'u-2',
        }),
      );
      expect(r).toMatchObject({
        nombres: 'Ana Lucía',
        dni: '****5678',
        actualizadoPor: 'biblio2',
      });
    });

    it('HU-011 #2: un lector inexistente o dado de baja → 404', async () => {
      repo.findOneBy.mockResolvedValue(null);
      await expect(
        service.actualizar('l-x', { nombres: 'X' }, usuario, hoy),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('HU-011 #3: valida el nuevo DNI y la fecha de nacimiento como en el alta', async () => {
      const errores = await erroresDe(
        service.actualizar(
          'l-1',
          { dni: '1234', fechaNacimiento: '2030-01-01' },
          usuario,
          hoy,
        ),
      );
      expect(Object.keys(errores).sort()).toEqual(['dni', 'fechaNacimiento']);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('HU-011 #4: si la nueva fecha lo vuelve menor de edad, exige apoderado y consentimiento (RN-09)', async () => {
      const errores = await erroresDe(
        service.actualizar(
          'l-1',
          { fechaNacimiento: '2012-03-01' },
          usuario,
          hoy,
        ),
      );
      expect(Object.keys(errores).sort()).toEqual([
        'apoderadoDni',
        'apoderadoNombre',
        'consentimientoApoderado',
      ]);
    });

    it('HU-011 #5: un menor que pasa a mayor de edad pierde los datos del apoderado', async () => {
      repo.findOneBy.mockResolvedValue({
        ...existente(),
        fechaNacimiento: '2012-03-01',
        apoderadoDni: '87654321',
        apoderadoNombre: 'Rosa',
        consentimientoApoderado: true,
      });
      const r = await service.actualizar(
        'l-1',
        { fechaNacimiento: '2000-03-01' },
        usuario,
        hoy,
      );
      expect(r).toMatchObject({
        esMenor: false,
        apoderadoDni: null,
        apoderadoNombre: null,
        consentimientoApoderado: false,
      });
    });

    it('HU-011 #6: completar el apoderado de un menor guarda sus datos con el DNI del apoderado enmascarado', async () => {
      const r = await service.actualizar(
        'l-1',
        {
          fechaNacimiento: '2012-03-01',
          apoderadoDni: '87654321',
          apoderadoNombre: 'Rosa Mamani',
          consentimientoApoderado: true,
        },
        usuario,
        hoy,
      );
      expect(r).toMatchObject({
        esMenor: true,
        apoderadoDni: '****4321',
        consentimientoApoderado: true,
      });
    });

    it('HU-011 #7: un DNI que ya tiene otro lector → 409', async () => {
      repo.existsBy.mockResolvedValue(true);
      await expect(
        service.actualizar('l-1', { dni: '87654321' }, usuario, hoy),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('HU-011 #7: conservar el mismo DNI no lo considera duplicado', async () => {
      await service.actualizar('l-1', { dni: '12345678' }, usuario, hoy);
      expect(repo.existsBy).not.toHaveBeenCalled();
    });

    it('HU-011 #8: dos ediciones simultáneas al mismo DNI: la restricción UNIQUE responde 409', async () => {
      repo.save.mockRejectedValue(
        new QueryFailedError('UPDATE', [], { code: '23505' } as never),
      );
      await expect(
        service.actualizar('l-1', { dni: '87654321' }, usuario, hoy),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('HU-011 #8: cualquier otro error de la base se relanza', async () => {
      const error = new Error('conexión perdida');
      repo.save.mockRejectedValue(error);
      await expect(
        service.actualizar('l-1', { nombres: 'X' }, usuario, hoy),
      ).rejects.toBe(error);
    });
  });
});
