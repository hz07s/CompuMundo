import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { VencidosService } from '../prestamos/vencidos.service';
import { generarExcelIndicadores } from './exportadores/excel-indicadores';
import {
  IndicadoresService,
  inicioDeMes,
  mesesEntre,
} from './indicadores.service';

describe('IndicadoresService (ADR-022)', () => {
  // 09/dic/2026 en Lima.
  const ahora = new Date('2026-12-09T15:00:00Z');
  let query: jest.Mock;
  let marcar: jest.Mock;
  let service: IndicadoresService;

  beforeEach(() => {
    query = jest.fn().mockResolvedValue([]);
    marcar = jest.fn();
    service = new IndicadoresService(
      { query } as unknown as DataSource,
      { marcar } as unknown as VencidosService,
    );
  });

  it('calcula los meses del periodo y el inicio por defecto', () => {
    expect(inicioDeMes('2026-12-09', 5)).toBe('2026-07-01');
    expect(inicioDeMes('2026-02-10', 5)).toBe('2025-09-01');
    expect(mesesEntre('2026-11-15', '2027-02-01')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });

  it('por defecto toma los últimos 6 meses, marca los vencidos y rellena los meses vacíos', async () => {
    const r = await service.obtener({}, ahora);

    expect(marcar).toHaveBeenCalledWith(ahora);
    expect(r).toMatchObject({ desde: '2026-07-01', hasta: '2026-12-09' });
    expect(r.porMes).toHaveLength(6);
    expect(r.kpis).toMatchObject({
      prestamos: 0,
      tasaAtraso: null,
      promedioDiasPrestamo: null,
      usoColeccion: null,
    });
    expect((query.mock.calls[0] as unknown[])[1]).toEqual([
      '2026-07-01',
      '2026-12-09',
    ]);
  });

  it('convierte los conteos de PostgreSQL y enmascara el DNI', async () => {
    query.mockImplementation((sql: string) => {
      if (sql.includes('avg(')) {
        return Promise.resolve([
          {
            prestamos: '40',
            lectores: '12',
            devueltos: '30',
            tardios: '4',
            dias: '2.666',
            renovados: '3',
          },
        ]);
      }
      if (sql.includes('l.dni')) {
        return Promise.resolve([
          {
            nombres: 'Ana',
            apellidos: 'Quispe',
            dni: '72345678',
            codigo: '20231234',
            categoria: 'ESTUDIANTE',
            prestamos: '9',
            tardios: '1',
          },
        ]);
      }
      if (sql.includes('FROM ejemplares e WHERE e.activo')) {
        return Promise.resolve([{ total: '80', usados: '30' }]);
      }
      return Promise.resolve([]);
    });

    const r = await service.obtener(
      { desde: '2026-08-01', hasta: '2026-12-09' },
      ahora,
    );

    expect(r.kpis).toMatchObject({
      prestamos: 40,
      tasaAtraso: 13.3,
      promedioDiasPrestamo: 2.7,
      usoColeccion: 37.5,
    });
    expect(r.lectoresMasActivos[0]).toEqual({
      nombre: 'Ana Quispe',
      dni: '****5678',
      codigo: '20231234',
      categoria: 'ESTUDIANTE',
      prestamos: 9,
      conAtraso: 1,
    });
  });

  it.each([
    ['2026-12-01', '2026-11-01'],
    ['2023-01-01', '2026-12-01'],
  ])('rechaza el periodo %s → %s', async (desde, hasta) => {
    await expect(
      service.obtener({ desde, hasta }, ahora),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(query).not.toHaveBeenCalled();
  });

  it('exporta una hoja por tema', async () => {
    const datos = await service.obtener({}, ahora);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(
      (await generarExcelIndicadores(datos)) as unknown as ArrayBuffer,
    );
    expect(libro.worksheets.map((h) => h.name)).toEqual([
      'Resumen',
      'Por mes',
      'Obras más pedidas',
      'Por categoría',
      'Por tipo de lector',
      'Lectores más activos',
      'Por día',
    ]);
  });
});
