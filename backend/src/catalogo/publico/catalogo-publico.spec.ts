import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource } from 'typeorm';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import { CatalogoPublicoController } from './catalogo-publico.controller';
import { ConsultarCatalogoPublicoDto } from './catalogo-publico.dto';
import { CatalogoPublicoService } from './catalogo-publico.service';

describe('Catálogo público (ADR-023)', () => {
  const ahora = new Date('2026-12-09T15:00:00Z');
  let query: jest.Mock;
  let service: CatalogoPublicoService;

  const consulta = (datos: Record<string, unknown>) =>
    plainToInstance(ConsultarCatalogoPublicoDto, datos);

  beforeEach(() => {
    query = jest.fn().mockResolvedValue([]);
    service = new CatalogoPublicoService({ query } as unknown as DataSource);
  });

  it('arma la búsqueda por palabra, sin tildes, con parámetros y paginación', async () => {
    await service.buscar(
      consulta({ q: 'Introducción  Cormen', categoria: 'Algoritmos', page: 2 }),
      ahora,
    );

    const [sql, parametros] = query.mock.calls[0] as [string, unknown[]];
    expect(parametros).toEqual([
      '2026-12-09',
      'Algoritmos',
      '%introduccion%',
      '%cormen%',
      20,
      20,
    ]);
    expect(sql).not.toContain('Cormen');
    expect(sql).not.toContain('c.disponibles > 0');
  });

  it('con «disponibles» filtra las obras sin ejemplares libres', async () => {
    await service.buscar(consulta({ disponibles: 'true' }), ahora);
    expect((query.mock.calls[0] as [string])[0]).toContain('c.disponibles > 0');
  });

  it('convierte los conteos y solo informa la próxima devolución si no hay disponibles', async () => {
    query.mockResolvedValue([
      {
        id: 'o-1',
        titulo: 'Compiladores',
        autores: ['Aho'],
        categoria: 'Teoría',
        anio_edicion: 2008,
        volumen: null,
        ejemplares: '2',
        disponibles: '0',
        proxima: '2026-12-14',
        total: '2',
      },
      {
        id: 'o-2',
        titulo: 'Física universitaria',
        autores: ['Young'],
        categoria: 'Física',
        anio_edicion: 2013,
        volumen: 1,
        ejemplares: '3',
        disponibles: '1',
        proxima: '2026-12-11',
        total: '2',
      },
    ]);

    const r = await service.buscar(consulta({}), ahora);

    expect(r).toMatchObject({ total: 2, page: 1, limit: 20 });
    expect(r.data[0]).toMatchObject({
      disponibles: 0,
      proximaDevolucion: '2026-12-14',
    });
    expect(r.data[1]).toMatchObject({
      volumen: 1,
      disponibles: 1,
      proximaDevolucion: null,
    });
  });

  it('valida «disponibles» como booleano', async () => {
    expect(await validate(consulta({ disponibles: 'quizas' }))).toHaveLength(1);
    expect(await validate(consulta({ disponibles: 'false' }))).toHaveLength(0);
  });

  it('devuelve las categorías', async () => {
    query.mockResolvedValue([{ categoria: 'Bases de datos' }]);
    await expect(service.categorias()).resolves.toEqual(['Bases de datos']);
  });

  it('el controlador es público y delega en el servicio', async () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, CatalogoPublicoController)).toBe(
      true,
    );
    const buscar = jest.fn().mockResolvedValue('resultado');
    const categorias = jest.fn().mockResolvedValue(['X']);
    const controller = new CatalogoPublicoController({
      buscar,
      categorias,
    } as unknown as CatalogoPublicoService);
    const c = consulta({ q: 'sql' });
    await expect(controller.buscar(c)).resolves.toBe('resultado');
    expect(buscar).toHaveBeenCalledWith(c);
    await expect(controller.categorias()).resolves.toEqual(['X']);
  });
});
