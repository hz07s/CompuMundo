import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { DataSource } from 'typeorm';
import { CategoriaLector } from '../lectores/entities/lector.entity';
import { VencidosService } from '../prestamos/vencidos.service';
import type { IndicadoresDto } from './dto/indicadores.dto';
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

  it('el Excel lleva cada fila con su dato y nombres legibles', async () => {
    const datos: IndicadoresDto = {
      desde: '2026-08-01',
      hasta: '2026-12-09',
      generadoEn: ahora.toISOString(),
      kpis: {
        prestamos: 40,
        lectoresAtendidos: 12,
        devueltos: 30,
        devueltosConAtraso: 4,
        tasaAtraso: null,
        promedioDiasPrestamo: null,
        renovados: 3,
        activosHoy: 2,
        vencidosHoy: 1,
        usoColeccion: null,
      },
      porMes: [{ mes: '2026-09', prestamos: 40, devueltos: 30, conAtraso: 4 }],
      porDiaSemana: [{ dia: 3, prestamos: 9 }],
      obrasMasPedidas: [
        {
          id: 'o-1',
          titulo: 'Código limpio',
          autores: 'Robert C. Martin',
          categoria: 'Ingeniería de software',
          prestamos: 7,
          ejemplares: 2,
        },
      ],
      porCategoriaObra: [{ categoria: 'Bases de datos', prestamos: 5 }],
      porCategoriaLector: [
        { categoria: CategoriaLector.DOCENTE, prestamos: 6 },
      ],
      lectoresMasActivos: [
        {
          nombre: 'Ana Quispe',
          dni: '****5678',
          codigo: null,
          categoria: CategoriaLector.ESTUDIANTE,
          prestamos: 9,
          conAtraso: 1,
        },
      ],
    };
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(
      (await generarExcelIndicadores(datos)) as unknown as ArrayBuffer,
    );
    const fila = (hoja: string, n = 2) =>
      (libro.getWorksheet(hoja)!.getRow(n).values as unknown[]).slice(1);

    expect(fila('Resumen', 7)).toEqual([
      'Tasa de devoluciones tardías (%)',
      '—',
    ]);
    expect(fila('Por tipo de lector')).toEqual(['Docente', 6]);
    expect(fila('Lectores más activos')).toEqual([
      'Ana Quispe',
      '****5678',
      '',
      'Estudiante',
      9,
      1,
    ]);
    expect(fila('Por día')).toEqual(['Miércoles', 9]);
    expect(fila('Obras más pedidas')[0]).toBe('Código limpio');
  });
});
