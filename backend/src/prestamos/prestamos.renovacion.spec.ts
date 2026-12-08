import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Ejemplar, EstadoEjemplar } from '../catalogo/entities/ejemplar.entity';
import { Obra } from '../catalogo/entities/obra.entity';
import { Rol } from '../usuarios/rol.enum';
import { DiasHabilesService } from './dias-habiles.service';
import { EstadoPrestamo, Prestamo } from './entities/prestamo.entity';
import { EstadoMorosidad, MorosidadService } from './morosidad.service';
import {
  DIAS_REGISTRO_DIFERIDO,
  PrestamosService,
  validarRegistroDiferido,
} from './prestamos.service';
import { ReglasPrestamoService } from './reglas-prestamo.service';

describe('PrestamosService · renovación (RN-10) y registro diferido (R-07)', () => {
  // Miércoles 11/nov/2026, 10:00 en Lima.
  const ahora = new Date('2026-11-11T15:00:00Z');
  const usuario = {
    id: 'u-1',
    nombreUsuario: 'biblio',
    rol: Rol.BIBLIOTECARIO,
  };
  const ejemplar = {
    id: 'e-1',
    obraId: 'o-1',
    codigo: 'CEDIS-2026-000001',
    estado: EstadoEjemplar.DISPONIBLE,
  } as Ejemplar;

  let manager: {
    findOne: jest.Mock;
    findOneBy: jest.Mock;
    findOneByOrFail: jest.Mock;
    update: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
  };
  let evaluar: jest.Mock;
  let servicio: PrestamosService;

  const prestamo = (datos: Partial<Prestamo> = {}) => ({
    id: 'p-1',
    lectorId: 'l-1',
    ejemplarId: 'e-1',
    estado: EstadoPrestamo.VIGENTE,
    fechaPrestamo: '2026-11-09',
    fechaDevolucion: '2026-11-12',
    renovaciones: 0,
    notaContingencia: null,
    ...datos,
  });

  beforeEach(() => {
    manager = {
      findOne: jest.fn(),
      findOneBy: jest.fn().mockResolvedValue({
        id: 'l-1',
        nombres: 'Ana',
        apellidos: 'Quispe',
        dni: '45678912',
      }),
      findOneByOrFail: jest.fn((entidad: unknown) =>
        Promise.resolve(
          entidad === Obra ? { id: 'o-1', titulo: 'Cálculo' } : ejemplar,
        ),
      ),
      update: jest.fn(),
      save: jest.fn((p: object) =>
        Promise.resolve({ ...p, id: 'p-9', creadoEn: ahora }),
      ),
      create: jest.fn((_e: unknown, datos: object) => datos),
    };
    evaluar = jest.fn().mockResolvedValue({ estado: EstadoMorosidad.LIBRE });
    const dataSource = {
      transaction: jest.fn((fn: (m: EntityManager) => Promise<unknown>) =>
        fn(manager as unknown as EntityManager),
      ),
    };
    servicio = new PrestamosService(
      dataSource as unknown as DataSource,
      {
        validarSinPrestamoActivo: jest.fn(),
        traducirErrorDeInsercion: (e: unknown) => {
          throw e;
        },
      } as unknown as ReglasPrestamoService,
      { evaluar } as unknown as MorosidadService,
      new DiasHabilesService(),
    );
  });

  describe('RN-10 renovación', () => {
    it('extiende el plazo a hoy + 3 días hábiles y cuenta la renovación', async () => {
      manager.findOne.mockResolvedValue(prestamo());

      const r = await servicio.renovar('p-1', usuario, ahora);

      expect(r).toEqual({
        id: 'p-1',
        fechaDevolucionAnterior: '2026-11-12',
        fechaDevolucion: '2026-11-16',
        renovaciones: 1,
        ejemplar: { codigo: 'CEDIS-2026-000001', titulo: 'Cálculo' },
      });
      expect(manager.update).toHaveBeenCalledWith(Prestamo, 'p-1', {
        fechaDevolucion: '2026-11-16',
        renovaciones: 1,
        actualizadoPor: 'u-1',
      });
    });

    it.each([
      [{ estado: EstadoPrestamo.VENCIDO }, /vencido no se renueva/],
      [{ estado: EstadoPrestamo.DEVUELTO }, /ya fue devuelto/],
      [{ renovaciones: 1 }, /máximo de renovaciones/],
      [{ fechaDevolucion: '2026-11-16' }, /no amplía el plazo todavía/],
    ])('rechaza %o con 409', async (datos, mensaje) => {
      manager.findOne.mockResolvedValue(prestamo(datos));

      await expect(servicio.renovar('p-1', usuario, ahora)).rejects.toThrow(
        mensaje,
      );
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('un lector bloqueado por morosidad no renueva (RN-02)', async () => {
      manager.findOne.mockResolvedValue(prestamo());
      evaluar.mockResolvedValue({ estado: EstadoMorosidad.BLOQUEADO });

      await expect(
        servicio.renovar('p-1', usuario, ahora),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('un préstamo inexistente responde 404', async () => {
      manager.findOne.mockResolvedValue(null);

      await expect(
        servicio.renovar('x', usuario, ahora),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('R-07 registro diferido', () => {
    const hoy = '2026-11-11';

    it('una operación de hoy es un registro normal', () => {
      expect(
        validarRegistroDiferido('f', undefined, undefined, hoy),
      ).toBeNull();
      expect(validarRegistroDiferido('f', hoy, undefined, hoy)).toBeNull();
    });

    it.each([
      ['2026-11-12', 'La fecha no puede ser posterior a hoy'],
      ['2026-11-03', `los últimos ${DIAS_REGISTRO_DIFERIDO} días`],
    ])('rechaza la fecha %s', (fecha, mensaje) => {
      expect(() =>
        validarRegistroDiferido('f', fecha, 'Corte de internet', hoy),
      ).toThrow(BadRequestException);
      try {
        validarRegistroDiferido('f', fecha, 'Corte de internet', hoy);
      } catch (e) {
        expect(
          JSON.stringify((e as BadRequestException).getResponse()),
        ).toContain(mensaje);
      }
    });

    it('exige un motivo', () => {
      expect(() =>
        validarRegistroDiferido('f', '2026-11-10', 'x', hoy),
      ).toThrow(BadRequestException);
    });

    it('registra un préstamo anotado en la planilla con su fecha real, ya vencido si corresponde', async () => {
      manager.findOne.mockResolvedValue(ejemplar);

      const r = await servicio.registrar(
        {
          lectorId: 'l-1',
          codigoEjemplar: 'cedis-2026-000001',
          fechaPrestamo: '2026-11-05',
          motivoContingencia: 'Corte de internet en la biblioteca',
        },
        usuario,
        ahora,
      );

      expect(manager.create).toHaveBeenCalledWith(
        Prestamo,
        expect.objectContaining({
          fechaPrestamo: '2026-11-05',
          fechaDevolucion: '2026-11-10',
          estado: EstadoPrestamo.VENCIDO,
          notaContingencia:
            'Préstamo del 2026-11-05 registrado el 2026-11-11: Corte de internet en la biblioteca',
        }),
      );
      expect(r.fechaPrestamo).toBe('2026-11-05');
    });

    it('registra una devolución diferida con su fecha y conserva la nota del préstamo', async () => {
      manager.findOne.mockResolvedValue(
        prestamo({ notaContingencia: 'Préstamo diferido' }),
      );

      const r = await servicio.registrarDevolucion('p-1', usuario, ahora, {
        fechaDevuelto: '2026-11-10',
        motivoContingencia: 'Sin internet el martes',
      });

      expect(r).toMatchObject({
        fechaDevuelto: '2026-11-10',
        conAtraso: false,
      });
      expect(manager.update).toHaveBeenCalledWith(
        Prestamo,
        'p-1',
        expect.objectContaining({
          fechaDevuelto: '2026-11-10',
          notaContingencia:
            'Préstamo diferido\nDevolución del 2026-11-10 registrada el 2026-11-11: Sin internet el martes',
        }),
      );
    });

    it('la devolución diferida no puede ser anterior al préstamo', async () => {
      manager.findOne.mockResolvedValue(prestamo());

      await expect(
        servicio.registrarDevolucion('p-1', usuario, ahora, {
          fechaDevuelto: '2026-11-06',
          motivoContingencia: 'Corte de internet',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
