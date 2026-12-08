import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { ConsultarObrasDto } from './dto/consultar-obras.dto';
import { Rol } from '../usuarios/rol.enum';
import { Ejemplar, EstadoEjemplar } from './entities/ejemplar.entity';
import { Obra } from './entities/obra.entity';
import { ObrasService } from './obras.service';

describe('ObrasService', () => {
  const obra = {
    id: 'o-1',
    titulo: 'Cálculo',
    categoria: 'Matemáticas',
    autores: ['Stewart'],
    fechaPublicacion: '2012-01-15',
    volumen: 2,
    anioEdicion: 2012,
    activo: true,
    creadoEn: new Date('2026-10-01'),
  } as Obra;

  const usuario = {
    id: 'u-1',
    nombreUsuario: 'biblio',
    rol: Rol.BIBLIOTECARIO,
  };

  let manager: {
    create: jest.Mock;
    save: jest.Mock;
    insert: jest.Mock;
    existsBy: jest.Mock;
    update: jest.Mock;
  };
  let obras: {
    findOneBy: jest.Mock;
    find: jest.Mock;
    update: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let listado: {
    where: jest.Mock;
    andWhere: jest.Mock;
    orderBy: jest.Mock;
    addOrderBy: jest.Mock;
    skip: jest.Mock;
    take: jest.Mock;
    select: jest.Mock;
    getManyAndCount: jest.Mock;
    getRawMany: jest.Mock;
  };
  let ejemplares: {
    find: jest.Mock;
    findOneBy: jest.Mock;
    update: jest.Mock;
    createQueryBuilder: jest.Mock;
  };
  let conteos: Array<{ obraId: string; total: string; disponibles: string }>;
  let codigos: { reservar: jest.Mock };
  let service: ObrasService;

  beforeEach(() => {
    manager = {
      create: jest.fn((_entidad: unknown, datos: object) => datos),
      save: jest.fn((datos: object) =>
        Promise.resolve({ ...datos, id: 'o-1' }),
      ),
      insert: jest.fn(),
      existsBy: jest.fn().mockResolvedValue(true),
      update: jest.fn(),
    };
    const dataSource = {
      transaction: jest.fn((fn: (m: EntityManager) => Promise<unknown>) =>
        fn(manager as unknown as EntityManager),
      ),
    };
    conteos = [{ obraId: 'o-1', total: '3', disponibles: '2' }];
    const qb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      setParameter: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn(() => Promise.resolve(conteos)),
    };
    listado = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[obra], 1]),
      getRawMany: jest.fn().mockResolvedValue([]),
    };
    obras = {
      findOneBy: jest.fn().mockResolvedValue(obra),
      find: jest.fn().mockResolvedValue([obra]),
      update: jest.fn(),
      createQueryBuilder: jest.fn(() => listado),
    };
    ejemplares = {
      find: jest.fn().mockResolvedValue([
        {
          id: 'e-1',
          codigo: 'CEDIS-2026-000001',
          estado: EstadoEjemplar.DISPONIBLE,
        },
      ]),
      findOneBy: jest.fn(),
      update: jest.fn(),
      createQueryBuilder: jest.fn(() => qb),
    };
    codigos = {
      reservar: jest
        .fn()
        .mockResolvedValue(['CEDIS-2026-000001', 'CEDIS-2026-000002']),
    };
    service = new ObrasService(
      dataSource as unknown as DataSource,
      obras as unknown as Repository<Obra>,
      ejemplares as unknown as Repository<Ejemplar>,
      codigos,
    );
  });

  it('crea la obra y un ejemplar por código reservado en la misma transacción', async () => {
    await service.crear(
      {
        titulo: 'Cálculo',
        categoria: 'Matemáticas',
        autores: ['Stewart'],
        fechaPublicacion: '2012-01-15',
        anioEdicion: 2012,
        volumen: 2,
        cantidad: 2,
      },
      usuario,
    );

    expect(manager.create).toHaveBeenCalledWith(
      Obra,
      expect.objectContaining({
        volumen: 2,
        anioEdicion: 2012,
        creadoPor: 'u-1',
        actualizadoPor: 'u-1',
      }),
    );
    expect(codigos.reservar).toHaveBeenCalledWith(manager, 2);
    expect(manager.insert).toHaveBeenCalledWith(Ejemplar, [
      {
        obraId: 'o-1',
        codigo: 'CEDIS-2026-000001',
        creadoPor: 'u-1',
        actualizadoPor: 'u-1',
      },
      {
        obraId: 'o-1',
        codigo: 'CEDIS-2026-000002',
        creadoPor: 'u-1',
        actualizadoPor: 'u-1',
      },
    ]);
  });

  it('el detalle incluye ejemplares, total y disponibilidad calculada', async () => {
    const detalle = await service.detalle('o-1');

    expect(detalle).toMatchObject({
      id: 'o-1',
      volumen: 2,
      anioEdicion: 2012,
      totalEjemplares: 3,
      disponibilidad: 2,
      ejemplares: [
        { id: 'e-1', codigo: 'CEDIS-2026-000001', estado: 'DISPONIBLE' },
      ],
    });
  });

  it('una obra sin ejemplares activos tiene disponibilidad 0', async () => {
    conteos = [];

    await expect(service.detalle('o-1')).resolves.toMatchObject({
      totalEjemplares: 0,
      disponibilidad: 0,
    });
  });

  it('el detalle de una obra inexistente responde 404', async () => {
    obras.findOneBy.mockResolvedValue(null);

    await expect(service.detalle('x')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('agregar ejemplares a una obra inexistente responde 404 y no reserva códigos', async () => {
    manager.existsBy.mockResolvedValue(false);

    await expect(
      service.agregarEjemplares('x', { cantidad: 2 }, usuario),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(codigos.reservar).not.toHaveBeenCalled();
  });

  it('agrega ejemplares a una obra existente', async () => {
    await service.agregarEjemplares('o-1', { cantidad: 2 }, usuario);

    expect(codigos.reservar).toHaveBeenCalledWith(manager, 2);
    expect(manager.insert).toHaveBeenCalledWith(Ejemplar, [
      expect.objectContaining({ creadoPor: 'u-1', actualizadoPor: 'u-1' }),
      expect.objectContaining({ creadoPor: 'u-1', actualizadoPor: 'u-1' }),
    ]);
    expect(manager.update).toHaveBeenCalledWith(Obra, 'o-1', {
      actualizadoPor: 'u-1',
    });
  });

  it('lista paginado con conteos por obra', async () => {
    const query = Object.assign(new ConsultarObrasDto(), {
      page: 2,
      limit: 10,
    });

    const resultado = await service.listar(query);

    expect(listado.skip).toHaveBeenCalledWith(10);
    expect(listado.take).toHaveBeenCalledWith(10);
    expect(listado.andWhere).not.toHaveBeenCalled();
    expect(resultado).toMatchObject({
      total: 1,
      page: 2,
      limit: 10,
      data: [{ id: 'o-1', disponibilidad: 2 }],
    });
  });

  it('una página vacía no consulta conteos', async () => {
    listado.getManyAndCount.mockResolvedValue([[], 0]);

    await expect(
      service.listar(new ConsultarObrasDto()),
    ).resolves.toMatchObject({
      data: [],
      total: 0,
    });
    expect(ejemplares.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('busca sin tildes ni comodines y filtra por categoría', async () => {
    await service.listar(
      Object.assign(new ConsultarObrasDto(), {
        q: 'Ríos_100%',
        categoria: 'Literatura peruana',
      }),
    );

    expect(listado.andWhere).toHaveBeenCalledWith('o.categoria = :categoria', {
      categoria: 'Literatura peruana',
    });
    expect(listado.andWhere).toHaveBeenCalledWith(expect.anything(), {
      patron: '%rios\\_100\\%%',
      codigo: 'RÍOS_100%',
    });
  });

  it('lista las categorías en uso', async () => {
    listado.getRawMany.mockResolvedValue([
      { categoria: 'Informática' },
      { categoria: 'Matemática' },
    ]);

    await expect(service.categorias()).resolves.toEqual([
      'Informática',
      'Matemática',
    ]);
  });

  describe('corregir una obra', () => {
    const ahora = new Date('2026-12-09T15:00:00Z');

    it('actualiza solo los campos enviados y registra quién la modificó', async () => {
      await service.actualizar(
        'o-1',
        {
          titulo: 'Cálculo de una variable',
          volumen: null as unknown as number,
        },
        usuario,
        ahora,
      );

      expect(obras.update).toHaveBeenCalledWith('o-1', {
        titulo: 'Cálculo de una variable',
        volumen: null,
        fechaPublicacion: '2012-01-15',
        anioEdicion: 2012,
        actualizadoPor: 'u-1',
      });
    });

    it('rechaza una edición anterior a la publicación', async () => {
      await expect(
        service.actualizar('o-1', { anioEdicion: 2000 }, usuario, ahora),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(obras.update).not.toHaveBeenCalled();
    });

    it('una obra inexistente responde 404', async () => {
      obras.findOneBy.mockResolvedValue(null);

      await expect(
        service.actualizar('x', { titulo: 'X' }, usuario, ahora),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('baja de un ejemplar (RNF-07)', () => {
    it('da de baja un ejemplar disponible', async () => {
      ejemplares.findOneBy.mockResolvedValue({
        id: 'e-1',
        codigo: 'CEDIS-2026-000001',
        estado: EstadoEjemplar.DISPONIBLE,
      });

      await service.darDeBajaEjemplar('o-1', 'e-1', usuario);

      expect(ejemplares.update).toHaveBeenCalledWith('e-1', {
        activo: false,
        actualizadoPor: 'u-1',
      });
    });

    it('no da de baja un ejemplar prestado', async () => {
      ejemplares.findOneBy.mockResolvedValue({
        id: 'e-1',
        codigo: 'CEDIS-2026-000001',
        estado: EstadoEjemplar.PRESTADO,
      });

      await expect(
        service.darDeBajaEjemplar('o-1', 'e-1', usuario),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(ejemplares.update).not.toHaveBeenCalled();
    });

    it('un ejemplar inexistente responde 404', async () => {
      ejemplares.findOneBy.mockResolvedValue(null);

      await expect(
        service.darDeBajaEjemplar('o-1', 'x', usuario),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('prepara el catálogo para exportar con disponibilidad y ejemplares', async () => {
    ejemplares.find.mockResolvedValue([
      {
        codigo: 'CEDIS-2026-000001',
        estado: EstadoEjemplar.PRESTADO,
        creadoEn: new Date('2026-03-02'),
        obra,
      },
    ]);

    const datos = await service.datosExportacion();

    expect(datos.obras).toEqual([
      expect.objectContaining({ titulo: 'Cálculo', total: 3, disponibles: 2 }),
    ]);
    expect(datos.ejemplares).toEqual([
      expect.objectContaining({
        codigo: 'CEDIS-2026-000001',
        titulo: 'Cálculo',
        volumen: 2,
        estado: 'PRESTADO',
      }),
    ]);
  });
});
