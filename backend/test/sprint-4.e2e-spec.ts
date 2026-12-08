import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/create-test-app';
import { accessTokenDe, usuariosDePrueba } from './utils/usuarios-de-prueba';

interface Pagina<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}
interface LectorFila {
  id: string;
  dni: string;
  nombres: string;
  apellidos: string;
  categoria: string;
  actualizadoPor: string | null;
  apoderadoDni: string | null;
}
interface PrestamoFila {
  id: string;
  estado: string;
  diasAtraso: number;
  ejemplar: { codigo: string };
  lector: { dni: string };
  registradoPor: string | null;
}

/**
 * Sprint 4 · HU-009 (consultar y filtrar lectores), HU-011 (editar lector con
 * auditoría) y HU-008 (consultar y filtrar préstamos), contra la API completa.
 */
describe('Sprint 4: HU-009, HU-011 y HU-008 (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let tokenBiblio: string;
  let tokenAdmin: string;
  let biblioId: string;
  const usuarios = usuariosDePrueba('e2e-sprint4');
  const base = Number(String(Date.now()).slice(-6)) * 10;
  let seq = 0;
  const marca = `Zq${base}`; // apellido único de la suite para aislar las búsquedas
  const lectores: string[] = [];
  let obraId: string;

  const http = () => request(app.getHttpServer());
  const nuevoLector = async (nombres: string, categoria = 'ESTUDIANTE') => {
    const dni = `3${String(base + seq++).padStart(7, '0')}`;
    const [{ id }]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO lectores (dni, nombres, apellidos, categoria, fecha_nacimiento)
       VALUES ($1, $2, $3, $4, '1990-01-01') RETURNING id`,
      [dni, nombres, `${marca} Pérez`, categoria],
    );
    lectores.push(id);
    return { id, dni };
  };
  const nuevoEjemplar = async () => {
    const codigo = `S4-${base}-${seq++}`.slice(0, 20);
    const [{ id }]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO ejemplares (obra_id, codigo, estado) VALUES ($1, $2, 'PRESTADO') RETURNING id`,
      [obraId, codigo],
    );
    return { id, codigo };
  };
  const nuevoPrestamo = async (
    lectorId: string,
    estado: string,
    fechaPrestamo: string,
    fechaDevolucion: string,
    fechaDevuelto: string | null = null,
  ) => {
    const ejemplar = await nuevoEjemplar();
    await dataSource.query(
      `INSERT INTO prestamos (lector_id, ejemplar_id, fecha_prestamo, fecha_devolucion, fecha_devuelto, estado, creado_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        lectorId,
        ejemplar.id,
        fechaPrestamo,
        fechaDevolucion,
        fechaDevuelto,
        estado,
        biblioId,
      ],
    );
    return ejemplar.codigo;
  };
  const lectoresDe = (query: string, token = tokenBiblio) =>
    http().get(`/lectores?${query}`).set('Authorization', `Bearer ${token}`);
  const prestamosDe = (query: string, token = tokenBiblio) =>
    http().get(`/prestamos?${query}`).set('Authorization', `Bearer ${token}`);
  const editar = (id: string, body: object, token = tokenBiblio) =>
    http()
      .patch(`/lectores/${id}`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  let ana: { id: string; dni: string };
  let jose: { id: string; dni: string };
  let codigoVencido: string;

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
    await usuarios.crear(app);
    tokenBiblio = await accessTokenDe(app, usuarios.biblio);
    tokenAdmin = await accessTokenDe(app, usuarios.admin);
    [{ id: biblioId }] = await dataSource.query(
      'SELECT id FROM usuarios WHERE nombre_usuario = $1',
      [usuarios.biblio.nombreUsuario],
    );
    [{ id: obraId }] = await dataSource.query(
      `INSERT INTO obras (titulo, categoria, autores, fecha_publicacion, anio_edicion)
       VALUES ('Óptica e2e sprint 4', 'e2e', '{e2e}', '2000-01-01', 2000) RETURNING id`,
    );
    ana = await nuevoLector('Ána María');
    jose = await nuevoLector('José', 'DOCENTE');
    codigoVencido = await nuevoPrestamo(
      ana.id,
      'VIGENTE',
      '2026-01-05',
      '2026-01-08',
    );
    await nuevoPrestamo(
      jose.id,
      'DEVUELTO',
      '2026-02-02',
      '2026-02-05',
      '2026-02-09',
    );
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM prestamos WHERE lector_id = ANY($1)', [
      lectores,
    ]);
    await dataSource.query('DELETE FROM ejemplares WHERE obra_id = $1', [
      obraId,
    ]);
    await dataSource.query('DELETE FROM obras WHERE id = $1', [obraId]);
    await dataSource.query('DELETE FROM lectores WHERE id = ANY($1)', [
      lectores,
    ]);
    await usuarios.borrar(app);
    await app.close();
  });

  describe('HU-009 consultar y filtrar lectores', () => {
    it('HU-009 #1: lista los lectores con el DNI enmascarado, sin importar tildes ni mayúsculas', async () => {
      const res = await lectoresDe(`q=${marca.toLowerCase()} ana`).expect(200);
      const body = res.body as Pagina<LectorFila>;
      expect(body.total).toBe(1);
      expect(body.data[0]).toMatchObject({
        id: ana.id,
        nombres: 'Ána María',
        dni: `****${ana.dni.slice(-4)}`,
      });
      expect(JSON.stringify(body)).not.toContain(ana.dni);
    });

    it('HU-009 #2: filtra por categoría y busca por los últimos 4 dígitos del DNI', async () => {
      const porCategoria = await lectoresDe(
        `q=${marca}&categoria=DOCENTE`,
      ).expect(200);
      expect(
        (porCategoria.body as Pagina<LectorFila>).data.map((l) => l.id),
      ).toEqual([jose.id]);

      const porDni = await lectoresDe(`q=${jose.dni.slice(-4)}`).expect(200);
      expect(
        (porDni.body as Pagina<LectorFila>).data.map((l) => l.id),
      ).toContain(jose.id);
    });

    it('HU-009 #3: filtros inválidos → 400 agrupado por campo', async () => {
      const res = await lectoresDe('categoria=OTRA&limit=0').expect(400);
      expect(Object.keys((res.body as { errors: object }).errors)).toEqual(
        expect.arrayContaining(['categoria', 'limit']),
      );
    });

    it('HU-009 #4: sin token → 401', async () => {
      await http().get('/lectores').expect(401);
    });
  });

  describe('HU-011 editar lector con auditoría', () => {
    it('HU-011 #1: cambia los datos enviados y registra al usuario responsable', async () => {
      const res = await editar(jose.id, {
        nombres: 'José Luis',
        categoria: 'ADMINISTRATIVO',
      }).expect(200);
      expect(res.body).toMatchObject({
        nombres: 'José Luis',
        categoria: 'ADMINISTRATIVO',
        actualizadoPor: usuarios.biblio.nombreUsuario,
      });
      const [fila]: Array<{ nombres: string; actualizado_por: string }> =
        await dataSource.query(
          'SELECT nombres, actualizado_por FROM lectores WHERE id = $1',
          [jose.id],
        );
      expect(fila).toEqual({ nombres: 'José Luis', actualizado_por: biblioId });
    });

    it('HU-011 #2: volverlo menor sin apoderado → 400 y no cambia nada', async () => {
      const res = await editar(jose.id, {
        fechaNacimiento: `${new Date().getUTCFullYear() - 10}-01-01`,
      }).expect(400);
      expect(Object.keys((res.body as { errors: object }).errors)).toEqual(
        expect.arrayContaining(['apoderadoDni', 'consentimientoApoderado']),
      );
    });

    it('HU-011 #3: el DNI de otro lector → 409', async () => {
      await editar(jose.id, { dni: ana.dni }).expect(409);
    });

    it('HU-011 #4: un campo no permitido, un id inválido o un lector inexistente → 400 / 404', async () => {
      await editar(jose.id, { activo: false }).expect(400);
      await editar('no-es-uuid', { nombres: 'X' }).expect(400);
      await editar('6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f', {
        nombres: 'X',
      }).expect(404);
    });

    it('HU-011 #5: el Administrador no edita lectores → 403', async () => {
      await editar(jose.id, { nombres: 'X' }, tokenAdmin).expect(403);
    });
  });

  describe('HU-008 consultar y filtrar préstamos', () => {
    it('HU-008 #1: el listado marca los vencidos y calcula el atraso', async () => {
      const res = await prestamosDe(`q=${codigoVencido}`).expect(200);
      const [fila] = (res.body as Pagina<PrestamoFila>).data;
      expect(fila).toMatchObject({
        estado: 'VENCIDO',
        ejemplar: { codigo: codigoVencido },
        lector: { dni: `****${ana.dni.slice(-4)}` },
        registradoPor: usuarios.biblio.nombreUsuario,
      });
      expect(fila.diasAtraso).toBeGreaterThan(0);
    });

    it('HU-008 #2: filtra por estado, fechas y lector', async () => {
      const res = await prestamosDe(
        `estado=DEVUELTO&desde=2026-02-01&hasta=2026-02-28&q=${marca}`,
        tokenAdmin,
      ).expect(200);
      const body = res.body as Pagina<PrestamoFila>;
      expect(body.total).toBe(1);
      expect(body.data[0]).toMatchObject({ estado: 'DEVUELTO', diasAtraso: 4 });
    });

    it('HU-008 #3: fecha final anterior a la inicial o estado inválido → 400', async () => {
      await prestamosDe('desde=2026-03-01&hasta=2026-02-01').expect(400);
      await prestamosDe('estado=PERDIDO').expect(400);
      await prestamosDe('desde=2026-02-30').expect(400);
    });
  });
});
