import { BadRequestException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { Rol } from '../../usuarios/rol.enum';
import { Ejemplar } from '../entities/ejemplar.entity';
import { Obra } from '../entities/obra.entity';
import { AccionImportacion } from './importacion.dto';
import {
  claveObra,
  ImportacionCatalogoService,
  MAX_FILAS_IMPORTACION,
} from './importacion-catalogo.service';

const AHORA = new Date('2026-12-09T15:00:00Z');
const usuario = { id: 'u-1', nombreUsuario: 'rquispe', rol: Rol.BIBLIOTECARIO };
const ENCABEZADO =
  'Título;Autores;Categoría;Fecha de publicación;Año de edición;Volumen;Ejemplares';

function csv(...filas: string[]): Buffer {
  return Buffer.from([ENCABEZADO, ...filas].join('\n'), 'utf8');
}

describe('ImportacionCatalogoService (ADR-021)', () => {
  let existentes: Partial<Obra>[];
  let manager: { insert: jest.Mock; update: jest.Mock };
  let codigos: { reservar: jest.Mock };
  let service: ImportacionCatalogoService;

  beforeEach(() => {
    existentes = [
      {
        id: 'o-ríos',
        titulo: 'Los Ríos Profundos',
        autores: ['José María Arguedas'],
        volumen: null,
        anioEdicion: 2011,
        categoria: 'Literatura peruana',
      },
    ];
    let siguiente = 0;
    manager = {
      insert: jest.fn((_e: unknown, filas: unknown[]) =>
        Promise.resolve({
          identifiers: filas.map(() => ({ id: `nueva-${++siguiente}` })),
        }),
      ),
      update: jest.fn(),
    };
    const dataSource = {
      getRepository: () => ({ find: () => Promise.resolve(existentes) }),
      transaction: (fn: (m: EntityManager) => Promise<unknown>) =>
        fn(manager as unknown as EntityManager),
    };
    codigos = {
      reservar: jest.fn((_m: unknown, n: number) =>
        Promise.resolve(
          Array.from(
            { length: n },
            (_, i) => `CEDIS-2026-${String(i + 1).padStart(6, '0')}`,
          ),
        ),
      ),
    };
    service = new ImportacionCatalogoService(
      dataSource as unknown as DataSource,
      codigos,
    );
  });

  it('la misma obra se reconoce sin importar tildes, mayúsculas ni orden de autores', () => {
    expect(
      claveObra({
        titulo: 'QUÍMICA',
        autores: ['Goldsby', 'Chang'],
        anioEdicion: 2013,
      }),
    ).toBe(
      claveObra({
        titulo: 'química',
        autores: ['Chang', 'goldsby'],
        volumen: null,
        anioEdicion: 2013,
      }),
    );
  });

  it('la vista previa clasifica cada fila sin guardar nada', async () => {
    const { resumen, filas } = await service.vistaPrevia(
      csv(
        'los rios profundos;José María Arguedas;literatura PERUANA;2011;;;2',
        'Química;"Raymond Chang; Kenneth A. Goldsby";ciencia;2013;;;1',
        '"Química";"Raymond Chang; Kenneth A. Goldsby";Ciencia;2013;2013;;3',
        ';Sin título;X;2011;;;1',
      ),
      AHORA,
    );

    expect(filas.map((f) => [f.fila, f.accion])).toEqual([
      [2, AccionImportacion.EXISTENTE],
      [3, AccionImportacion.NUEVA],
      [4, AccionImportacion.REPETIDA],
      [5, AccionImportacion.ERROR],
    ]);
    expect(filas[0].categoria).toBe('Literatura peruana');
    expect(filas[0].avisos).toContain(
      'Categoría registrada como «Literatura peruana»',
    );
    expect(filas[2].filaOriginal).toBe(3);
    expect(filas[3].errores).toEqual(['Título: El título es obligatorio']);
    expect(resumen).toEqual({
      filas: 4,
      filasValidas: 3,
      filasConError: 1,
      obrasNuevas: 1,
      obrasExistentes: 1,
      ejemplares: 6,
    });
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('importa solo las filas válidas, sin duplicar obras y con códigos consecutivos por obra', async () => {
    const r = await service.importar(
      csv(
        'Los ríos profundos;José María Arguedas;Literatura peruana;2011;;;2',
        'Química;"Raymond Chang; Kenneth A. Goldsby";Ciencia;2013;;;1',
        'Química;"Raymond Chang; Kenneth A. Goldsby";Ciencia;2013;;;2',
        'Futura;Autor;X;2099;;;1',
      ),
      usuario,
      AHORA,
    );

    expect(manager.insert).toHaveBeenCalledWith(Obra, [
      expect.objectContaining({
        titulo: 'Química',
        autores: ['Raymond Chang', 'Kenneth A. Goldsby'],
        fechaPublicacion: '2013-01-01',
        anioEdicion: 2013,
        volumen: null,
        creadoPor: 'u-1',
      }),
    ]);
    expect(codigos.reservar).toHaveBeenCalledWith(manager, 5, AHORA);
    expect(r.obras).toEqual([
      {
        obraId: 'o-ríos',
        titulo: 'Los ríos profundos',
        volumen: null,
        existente: true,
        codigos: ['CEDIS-2026-000001', 'CEDIS-2026-000002'],
      },
      {
        obraId: 'nueva-1',
        titulo: 'Química',
        volumen: null,
        existente: false,
        codigos: [
          'CEDIS-2026-000003',
          'CEDIS-2026-000004',
          'CEDIS-2026-000005',
        ],
      },
    ]);
    expect(manager.insert).toHaveBeenCalledWith(
      Ejemplar,
      expect.arrayContaining([
        {
          obraId: 'o-ríos',
          codigo: 'CEDIS-2026-000001',
          creadoPor: 'u-1',
          actualizadoPor: 'u-1',
        },
      ]),
    );
    expect(manager.update).toHaveBeenCalledWith(Obra, ['o-ríos'], {
      actualizadoPor: 'u-1',
    });
    expect(r.resumen.filasConError).toBe(1);
  });

  it('con solo obras existentes no crea obras', async () => {
    await service.importar(
      csv('Los ríos profundos;José María Arguedas;Literatura peruana;2011;;;1'),
      usuario,
      AHORA,
    );

    expect(manager.insert).toHaveBeenCalledTimes(1);
    expect(manager.insert).toHaveBeenCalledWith(Ejemplar, expect.any(Array));
  });

  it('si ninguna fila es válida no guarda nada', async () => {
    await expect(
      service.importar(csv('X;;;;;;'), usuario, AHORA),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it.each([
    ['un archivo sin filas de datos', csv(), /no tiene filas para importar/],
    [
      'un archivo sin encabezado',
      Buffer.from('a;b\n1;2'),
      /No se encontró el encabezado/,
    ],
    [
      'demasiadas filas',
      csv(
        ...Array.from(
          { length: MAX_FILAS_IMPORTACION + 1 },
          () => 'A;B;C;2011',
        ),
      ),
      /el máximo por importación es 2000/,
    ],
    [
      'demasiados ejemplares',
      csv(...Array.from({ length: 11 }, (_, i) => `Obra ${i};B;C;2011;;;500`)),
      /suma 5500 ejemplares/,
    ],
  ])('rechaza %s con un mensaje claro', async (_caso, archivo, mensaje) => {
    const error = await service
      .vistaPrevia(archivo, AHORA)
      .catch((e: BadRequestException) => e);

    expect(error).toBeInstanceOf(BadRequestException);
    expect(
      JSON.stringify((error as BadRequestException).getResponse()),
    ).toMatch(mensaje);
  });
});
