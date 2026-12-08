import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { Rol } from '../usuarios/rol.enum';
import { PrestamosController } from './prestamos.controller';
import { ConsultaPrestamosService } from './consulta-prestamos.service';
import { PrestamosService } from './prestamos.service';

describe('PrestamosController', () => {
  const registrar = jest.fn().mockResolvedValue('registrado');
  const consultar = jest.fn().mockResolvedValue('consultado');
  const exportar = jest.fn().mockResolvedValue([]);
  const controller = new PrestamosController(
    { registrar } as unknown as PrestamosService,
    { consultar, exportar } as unknown as ConsultaPrestamosService,
  );

  it('HU-008: exporta el historial filtrado a Excel para ambos roles', async () => {
    const filtros = { estado: 'VENCIDO' } as never;

    const archivo = await controller.exportar(filtros);

    expect(exportar).toHaveBeenCalledWith(filtros);
    expect(archivo.getHeaders().disposition).toMatch(
      /^attachment; filename="prestamos-\d{4}-\d{2}-\d{2}\.xlsx"$/,
    );
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(
          PrestamosController.prototype,
          'exportar',
        )?.value as object,
      ),
    ).toEqual([Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR]);
  });

  it('HU-008: delega la consulta en ConsultaPrestamosService', async () => {
    const query = { page: 1, limit: 20, skip: 0 };
    await expect(controller.consultar(query as never)).resolves.toBe(
      'consultado',
    );
    expect(consultar).toHaveBeenCalledWith(query);
  });

  it('HU-008: la consulta la usan el Bibliotecario y el Administrador', () => {
    expect(
      Reflect.getMetadata(
        ROLES_KEY,
        Object.getOwnPropertyDescriptor(
          PrestamosController.prototype,
          'consultar',
        )?.value as object,
      ),
    ).toEqual([Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR]);
  });

  it('delega el registro en PrestamosService con el usuario autenticado', async () => {
    const dto = { lectorId: 'l-1', codigoEjemplar: 'CEDIS-2026-000001' };
    const usuario = { id: 'u-1', nombreUsuario: 'b', rol: Rol.BIBLIOTECARIO };

    await expect(controller.registrar(dto, usuario)).resolves.toBe(
      'registrado',
    );
    expect(registrar).toHaveBeenCalledWith(dto, usuario);
  });

  it('registrar préstamos es exclusivo del Bibliotecario', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, PrestamosController) as Rol[];

    expect(roles).toEqual([Rol.BIBLIOTECARIO]);
  });
});
