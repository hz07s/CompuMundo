import { BadRequestException } from '@nestjs/common';
import { Repository } from 'typeorm';
import {
  ConsultaPrestamosService,
  MAX_FILAS_EXPORTACION,
} from './consulta-prestamos.service';
import { generarExcelHistorial } from './exportacion-historial';
import { EstadoPrestamo, Prestamo } from './entities/prestamo.entity';
import { VencidosService } from './vencidos.service';

/** HU-008 · Consultar y filtrar préstamos (RF-05). */
describe('ConsultaPrestamosService (HU-008)', () => {
  // 10/11/2026 al mediodía en Lima.
  const ahora = new Date('2026-11-10T17:00:00Z');
  const base = { page: 1, limit: 20, skip: 0 };

  const prestamo = (datos: Partial<Prestamo>): Prestamo =>
    ({
      id: 'p-1',
      estado: EstadoPrestamo.VIGENTE,
      fechaPrestamo: '2026-11-02',
      fechaDevolucion: '2026-11-05',
      fechaDevuelto: null,
      justificacion: null,
      ejemplar: { codigo: 'CEDIS-2026-000001', obra: { titulo: 'Cálculo' } },
      lector: { nombres: 'Ana', apellidos: 'Quispe', dni: '45678912' },
      creador: { nombreUsuario: 'biblio' },
      ...datos,
    }) as unknown as Prestamo;

  let qb: Record<string, jest.Mock>;
  let marcar: jest.Mock;
  let service: ConsultaPrestamosService;

  beforeEach(() => {
    qb = {};
    for (const m of [
      'innerJoinAndSelect',
      'leftJoinAndSelect',
      'andWhere',
      'orderBy',
      'addOrderBy',
      'skip',
      'take',
    ]) {
      qb[m] = jest.fn(() => qb);
    }
    qb.getManyAndCount = jest.fn().mockResolvedValue([[prestamo({})], 1]);
    marcar = jest.fn().mockResolvedValue(0);
    service = new ConsultaPrestamosService(
      { createQueryBuilder: () => qb } as unknown as Repository<Prestamo>,
      { marcar } as unknown as VencidosService,
    );
  });

  it('HU-008 #1: marca los vencidos antes de consultar y devuelve el DNI enmascarado', async () => {
    const r = await service.consultar(base, ahora);

    expect(marcar).toHaveBeenCalledWith(ahora);
    expect(r).toMatchObject({ total: 1, page: 1, limit: 20 });
    expect(r.data[0]).toMatchObject({
      ejemplar: { codigo: 'CEDIS-2026-000001', titulo: 'Cálculo' },
      lector: { nombres: 'Ana', apellidos: 'Quispe', dni: '****8912' },
      registradoPor: 'biblio',
    });
  });

  it('HU-008 #2: filtra por estado y por rango de fechas del préstamo', async () => {
    await service.consultar(
      {
        ...base,
        estado: EstadoPrestamo.VENCIDO,
        desde: '2026-11-01',
        hasta: '2026-11-30',
      },
      ahora,
    );
    expect(qb.andWhere).toHaveBeenCalledWith('p.estado = :estado', {
      estado: EstadoPrestamo.VENCIDO,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('p.fecha_prestamo >= :desde', {
      desde: '2026-11-01',
    });
    expect(qb.andWhere).toHaveBeenCalledWith('p.fecha_prestamo <= :hasta', {
      hasta: '2026-11-30',
    });
  });

  it('HU-008 #3: una fecha final anterior a la inicial → 400 sin consultar', async () => {
    const error: unknown = await service
      .consultar({ ...base, desde: '2026-11-30', hasta: '2026-11-01' }, ahora)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(marcar).not.toHaveBeenCalled();
  });

  it('HU-008 #4: 4 dígitos buscan el final del DNI; el texto, código, título o lector', async () => {
    await service.consultar({ ...base, q: '8912' }, ahora);
    expect(qb.andWhere).toHaveBeenCalledWith('right(l.dni, 4) = :fin', {
      fin: '8912',
    });
    await service.consultar({ ...base, q: 'CEDIS-2026_0%' }, ahora);
    expect(qb.andWhere).toHaveBeenLastCalledWith(expect.anything(), {
      patron: '%cedis-2026\\_0\\%%',
    });
  });

  it('HU-008 #5: los días de atraso se cuentan hasta hoy si sigue vencido y hasta la devolución si ya se devolvió', async () => {
    qb.getManyAndCount.mockResolvedValue([
      [
        prestamo({ id: 'v', estado: EstadoPrestamo.VENCIDO }),
        prestamo({
          id: 'd-tarde',
          estado: EstadoPrestamo.DEVUELTO,
          fechaDevuelto: '2026-11-07',
        }),
        prestamo({
          id: 'd-a-tiempo',
          estado: EstadoPrestamo.DEVUELTO,
          fechaDevuelto: '2026-11-03',
        }),
        prestamo({ id: 'vigente', fechaDevolucion: '2026-11-12' }),
      ],
      4,
    ]);
    const r = await service.consultar(base, ahora);
    expect(r.data.map((p) => [p.id, p.diasAtraso])).toEqual([
      ['v', 5],
      ['d-tarde', 2],
      ['d-a-tiempo', 0],
      ['vigente', 0],
    ]);
  });

  it('HU-008 #5: un devuelto sin fecha registrada no suma atraso', async () => {
    qb.getManyAndCount.mockResolvedValue([
      [prestamo({ estado: EstadoPrestamo.DEVUELTO, fechaDevuelto: null })],
      1,
    ]);
    const r = await service.consultar(base, ahora);
    expect(r.data[0].diasAtraso).toBe(0);
  });

  describe('exportación a Excel', () => {
    it('trae todos los préstamos filtrados, sin paginar y con el DNI enmascarado', async () => {
      qb.getMany = jest.fn().mockResolvedValue([prestamo({})]);

      const filas = await service.exportar(
        { estado: EstadoPrestamo.VIGENTE },
        ahora,
      );

      expect(marcar).toHaveBeenCalledWith(ahora);
      expect(qb.skip).not.toHaveBeenCalled();
      expect(qb.take).toHaveBeenCalledWith(MAX_FILAS_EXPORTACION);
      expect(filas[0].lector.dni).toBe('****8912');
    });

    it('rechaza un rango de fechas invertido', async () => {
      await expect(
        service.exportar({ desde: '2026-11-30', hasta: '2026-11-01' }, ahora),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('genera el Excel con las fechas como fechas y el estado legible', async () => {
      const ExcelJS = (await import('exceljs')).default;
      const buffer = await generarExcelHistorial([
        {
          id: 'p-1',
          estado: EstadoPrestamo.DEVUELTO,
          fechaPrestamo: '2026-11-02',
          fechaDevolucion: '2026-11-05',
          fechaDevuelto: '2026-11-09',
          diasAtraso: 4,
          justificacion: null,
          ejemplar: { codigo: 'CEDIS-2026-000001', titulo: 'Cálculo' },
          lector: { nombres: 'Ana', apellidos: 'Quispe', dni: '****8912' },
          registradoPor: null,
        },
      ]);
      const libro = new ExcelJS.Workbook();
      await libro.xlsx.load(buffer as unknown as ArrayBuffer);
      const fila = libro.getWorksheet('Préstamos')!.getRow(2);

      expect(fila.getCell(1).value).toEqual(new Date('2026-11-02T00:00:00Z'));
      expect(fila.getCell(4).value).toBe('Quispe, Ana');
      expect(fila.getCell(5).value).toBe('****8912');
      expect(fila.getCell(8).value).toBe('Devuelto');
      expect(fila.getCell(9).value).toBe(4);
    });
  });
});
