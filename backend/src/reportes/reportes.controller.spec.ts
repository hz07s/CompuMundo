import { StreamableFile } from '@nestjs/common';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { VencidosController } from '../prestamos/vencidos.controller';
import { VencidosService } from '../prestamos/vencidos.service';
import { Rol } from '../usuarios/rol.enum';
import type { IndicadoresDto } from './dto/indicadores.dto';
import { MorosidadResponseDto } from './dto/morosidad.dto';
import { ReportesController } from './reportes.controller';
import { IndicadoresService } from './indicadores.service';
import { ReportesService } from './reportes.service';

/** HU-006 · Controladores del reporte de morosidad y del marcado manual (D-17). */
describe('ReportesController (HU-006) y VencidosController (RN-06)', () => {
  const reporte: MorosidadResponseDto = {
    generadoEn: '2026-12-07T15:00:00.000Z',
    total: 1,
    filas: [
      {
        codigoEjemplar: 'CEDIS-2026-000001',
        titulo: 'Cálculo',
        lector: 'Ana Quispe',
        dni: '****8912',
        fechaPrestamo: '2026-12-01',
        fechaDevolucion: '2026-12-04',
        diasAtraso: 3,
        registradoPor: 'biblio',
      },
    ],
  };
  const morosidad = jest.fn().mockResolvedValue(reporte);
  const controller = new ReportesController(
    { morosidad } as unknown as ReportesService,
    {} as IndicadoresService,
  );

  const cabeceras = (archivo: StreamableFile) => archivo.getHeaders();

  it('HU-006 #1: la consulta devuelve el reporte del servicio', async () => {
    await expect(controller.morosidad()).resolves.toBe(reporte);
  });

  it('HU-006 #3: exporta a PDF como adjunto con la fecha en el nombre', async () => {
    const archivo = await controller.morosidadPdf();
    const { type, disposition } = cabeceras(archivo);
    expect(type).toBe('application/pdf');
    expect(disposition).toMatch(
      /^attachment; filename="morosidad-\d{4}-\d{2}-\d{2}\.pdf"$/,
    );
  });

  it('HU-006 #2: exporta a Excel como adjunto con la fecha en el nombre', async () => {
    const archivo = await controller.morosidadExcel();
    const { type, disposition } = cabeceras(archivo);
    expect(type).toContain('spreadsheetml');
    expect(disposition).toMatch(/filename="morosidad-.*\.xlsx"$/);
  });

  it('el reporte lo ven el Bibliotecario y el Administrador', () => {
    expect(
      (Reflect.getMetadata(ROLES_KEY, ReportesController) as Rol[]).sort(),
    ).toEqual([Rol.ADMINISTRADOR, Rol.BIBLIOTECARIO]);
  });

  it('RN-06: el marcado manual devuelve cuántos préstamos pasaron a Vencido', async () => {
    const vencidos = new VencidosController({
      marcar: jest.fn().mockResolvedValue(2),
    } as unknown as VencidosService);
    await expect(vencidos.marcar()).resolves.toEqual({ marcados: 2 });
  });

  it('ADR-022: los indicadores delegan en el servicio y se exportan a Excel', async () => {
    const datos = {
      desde: '2026-07-01',
      hasta: '2026-12-08',
      kpis: {},
      porMes: [],
      porDiaSemana: [],
      obrasMasPedidas: [],
      porCategoriaObra: [],
      porCategoriaLector: [],
      lectoresMasActivos: [],
    } as unknown as IndicadoresDto;
    const obtener = jest.fn().mockResolvedValue(datos);
    const conIndicadores = new ReportesController(
      {} as ReportesService,
      { obtener } as unknown as IndicadoresService,
    );
    const filtros = { desde: '2026-07-01' };
    await expect(conIndicadores.obtenerIndicadores(filtros)).resolves.toBe(
      datos,
    );
    expect(obtener).toHaveBeenCalledWith(filtros);

    const archivo = await conIndicadores.indicadoresExcel(filtros);
    expect(cabeceras(archivo).disposition).toBe(
      'attachment; filename="indicadores-2026-07-01-a-2026-12-08.xlsx"',
    );
  });
});
