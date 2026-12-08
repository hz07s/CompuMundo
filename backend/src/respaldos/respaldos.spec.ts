import ExcelJS from 'exceljs';
import { DataSource, EntityManager } from 'typeorm';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { Rol } from '../usuarios/rol.enum';
import { RespaldosController } from './respaldos.controller';
import { RespaldosService } from './respaldos.service';

describe('Respaldo completo (ADR-021)', () => {
  const admin = { id: 'u-0', nombreUsuario: 'admin', rol: Rol.ADMINISTRADOR };
  let consultas: string[];
  let nivel: string | undefined;
  let service: RespaldosService;

  beforeEach(() => {
    consultas = [];
    const manager = {
      query: jest.fn((sql: string) => {
        consultas.push(sql);
        if (sql.includes('FROM obras o')) {
          return Promise.resolve([
            {
              id: 'o-1',
              titulo: 'Álgebra',
              fecha_publicacion: '2017-01-16',
              activo: true,
              creado_en: new Date('2026-03-02T15:30:00Z'),
              volumen: null,
            },
          ]);
        }
        return Promise.resolve([]);
      }),
    };
    const dataSource = {
      transaction: (n: string, fn: (m: EntityManager) => Promise<unknown>) => {
        nivel = n;
        return fn(manager as unknown as EntityManager);
      },
    };
    service = new RespaldosService(dataSource as unknown as DataSource);
  });

  async function libroDe(buffer: Buffer) {
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(buffer as unknown as ArrayBuffer);
    return libro;
  }

  it('una hoja por tabla, tomadas en una sola instantánea', async () => {
    const libro = await libroDe(
      await service.generar(admin, new Date('2026-12-09T15:00:00Z')),
    );

    expect(nivel).toBe('REPEATABLE READ');
    expect(libro.worksheets.map((h) => h.name)).toEqual([
      'Resumen',
      'Obras',
      'Ejemplares',
      'Lectores',
      'Préstamos',
      'Desbloqueos',
      'Usuarios',
    ]);
    const resumen = libro.getWorksheet('Resumen')!;
    expect(resumen.getCell('B3').value).toBe('admin');
    expect(resumen.getCell('B7').value).toBe(1);
  });

  it('convierte fechas a la hora de Lima y los booleanos a Sí/No', async () => {
    const obras = (await libroDe(await service.generar(admin))).getWorksheet(
      'Obras',
    )!;

    expect(obras.getCell('E2').value).toEqual(new Date('2017-01-16T00:00:00Z'));
    expect(obras.getCell('H2').value).toBe('Sí');
    // 15:30 UTC = 10:30 en Lima.
    expect(obras.getCell('I2').value).toEqual(new Date('2026-03-02T10:30:00Z'));
    expect(obras.getCell('G2').value).toBeNull();
  });

  it('nunca exporta contraseñas ni tokens', async () => {
    await service.generar(admin);

    expect(consultas.join(' ')).not.toMatch(/password|token/i);
  });

  it('solo el Administrador descarga el respaldo', async () => {
    const controller = new RespaldosController(service);

    expect(Reflect.getMetadata(ROLES_KEY, RespaldosController)).toEqual([
      Rol.ADMINISTRADOR,
    ]);
    const archivo = await controller.completo(admin);
    expect(archivo.getHeaders().disposition).toMatch(/respaldo-cedis-.*\.xlsx/);
  });
});
