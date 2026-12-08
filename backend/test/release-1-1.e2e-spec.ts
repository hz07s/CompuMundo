import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import {
  DiasHabilesService,
  hoyEnLima,
} from '../src/prestamos/dias-habiles.service';
import type {
  ResultadoImportacionLectoresDto,
  VistaPreviaLectoresDto,
} from '../src/lectores/importacion/importacion-lectores.dto';
import type { PrestamoResponseDto } from '../src/prestamos/dto/prestamo.dto';
import type { IndicadoresDto } from '../src/reportes/dto/indicadores.dto';
import { createTestApp } from './utils/create-test-app';
import { accessTokenDe, usuariosDePrueba } from './utils/usuarios-de-prueba';

/**
 * ADR-022 · Release 1.1 para la biblioteca de la EPIS: nómina de lectores
 * desde Excel/CSV, verificación por código universitario, renovación (RN-10),
 * registro diferido por contingencia (R-07) e indicadores.
 */
describe('Release 1.1 · biblioteca universitaria (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let tokenBiblio: string;
  let tokenAdmin: string;
  const usuarios = usuariosDePrueba('e2e-r11');
  const base = Number(String(Date.now()).slice(-5));
  const dni = (n: number) => `6${String(base * 10 + n).padStart(7, '0')}`;
  const cui = (n: number) => `E2E${String(base * 10 + n).padStart(8, '0')}`;
  let obraId: string;
  const hoy = hoyEnLima();
  const diaRelativo = (dias: number) => {
    const d = new Date(`${hoy}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };

  const http = () => request(app.getHttpServer());
  const csv = (...filas: string[]) =>
    Buffer.from(
      [
        'DNI;Apellidos;Nombres;Categoría;Fecha de nacimiento;Código universitario;Escuela profesional',
        ...filas,
      ].join('\n'),
      'utf8',
    );

  const nuevoEjemplar = async (n: number): Promise<string> => {
    const codigo = `R11-${base}-${n}`;
    await dataSource.query(
      `INSERT INTO ejemplares (obra_id, codigo, estado) VALUES ($1, $2, 'DISPONIBLE')`,
      [obraId, codigo],
    );
    return codigo;
  };
  const lectorId = async (n: number): Promise<string> => {
    const [{ id }]: Array<{ id: string }> = await dataSource.query(
      'SELECT id FROM lectores WHERE dni = $1',
      [dni(n)],
    );
    return id;
  };

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
    await usuarios.crear(app);
    tokenBiblio = await accessTokenDe(app, usuarios.biblio);
    tokenAdmin = await accessTokenDe(app, usuarios.admin);
    [{ id: obraId }] = await dataSource.query(
      `INSERT INTO obras (titulo, categoria, autores, fecha_publicacion, anio_edicion)
       VALUES ('e2e r11 Ingeniería de software', 'e2e-r11', '{Sommerville}', '2011-01-01', 2011) RETURNING id`,
    );
  });

  afterAll(async () => {
    await dataSource.query(
      `DELETE FROM prestamos WHERE ejemplar_id IN (SELECT id FROM ejemplares WHERE obra_id = $1)`,
      [obraId],
    );
    await dataSource.query('DELETE FROM ejemplares WHERE obra_id = $1', [
      obraId,
    ]);
    await dataSource.query('DELETE FROM obras WHERE id = $1', [obraId]);
    await dataSource.query(`DELETE FROM lectores WHERE dni = ANY($1)`, [
      [0, 1, 2, 3, 4].map(dni),
    ]);
    await usuarios.borrar(app);
    await app.close();
  });

  it('importa la nómina: vista previa, registro y la segunda vez los omite', async () => {
    const archivo = csv(
      `${dni(0)};Quispe Mamani;Ana Lucía;Estudiante;14/03/2005;${cui(0)};Ingeniería de Sistemas`,
      `${dni(1)};Zegarra Pinto;Jorge;Docente;02/09/1978;;Ingeniería de Sistemas`,
      `${dni(2)};Ríos;Luz;Invitado;01/01/2004;;`,
    );
    const subir = (ruta: string) =>
      http()
        .post(ruta)
        .set('Authorization', `Bearer ${tokenBiblio}`)
        .attach('archivo', archivo, 'nomina.csv');

    const previa = await subir('/lectores/importacion/vista-previa').expect(
      201,
    );
    expect((previa.body as VistaPreviaLectoresDto).resumen).toEqual({
      filas: 3,
      nuevos: 2,
      existentes: 0,
      filasConError: 1,
    });
    expect((previa.body as VistaPreviaLectoresDto).filas[0].dni).toBe(
      `****${dni(0).slice(-4)}`,
    );

    const r = await subir('/lectores/importacion').expect(201);
    expect((r.body as ResultadoImportacionLectoresDto).registrados).toBe(2);

    const otra = await subir('/lectores/importacion/vista-previa').expect(201);
    expect((otra.body as VistaPreviaLectoresDto).resumen.existentes).toBe(2);
    await subir('/lectores/importacion').expect(400);
  });

  it('el Administrador no importa lectores (403)', async () => {
    await http()
      .post('/lectores/importacion/vista-previa')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .attach('archivo', csv(), 'nomina.csv')
      .expect(403);
  });

  it('verifica al lector por su código universitario y lo busca por él', async () => {
    const v = await http()
      .post('/lectores/verificacion')
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .send({ codigo: cui(0).toLowerCase() })
      .expect(200);
    expect(v.body).toMatchObject({
      dni: dni(0),
      codigo: cui(0),
      escuela: 'Ingeniería de Sistemas',
    });

    const l = await http()
      .get('/lectores')
      .query({ q: cui(0) })
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(200);
    expect((l.body as { data: unknown[] }).data).toHaveLength(1);
  });

  it('RN-10: renueva una vez un préstamo vigente y rechaza la segunda', async () => {
    const codigo = await nuevoEjemplar(1);
    const lector = await lectorId(0);
    // Préstamo de hace 2 días hábiles: la renovación amplía el plazo.
    const [{ id }]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO prestamos (lector_id, ejemplar_id, fecha_prestamo, fecha_devolucion, estado)
       SELECT $1, e.id, $3, $3, 'VIGENTE' FROM ejemplares e WHERE e.codigo = $2 RETURNING id`,
      [lector, codigo, hoy],
    );
    await dataSource.query(
      `UPDATE ejemplares SET estado = 'PRESTADO' WHERE codigo = $1`,
      [codigo],
    );

    const activo = await http()
      .get('/prestamos/activo')
      .query({ codigoEjemplar: codigo })
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(200);
    expect(activo.body).toMatchObject({ renovaciones: 0, renovable: true });

    const r = await http()
      .patch(`/prestamos/${id}/renovacion`)
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(200);
    expect(r.body).toMatchObject({
      fechaDevolucionAnterior: hoy,
      fechaDevolucion: new DiasHabilesService().sumar(hoy),
      renovaciones: 1,
    });

    await http()
      .patch(`/prestamos/${id}/renovacion`)
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(409);
    await http()
      .patch(`/prestamos/${id}/devolucion`)
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(200);
  });

  it('R-07: registra un préstamo y su devolución anotados en la planilla, con motivo', async () => {
    const codigo = await nuevoEjemplar(2);
    const lector = await lectorId(1);

    const sinMotivo = await http()
      .post('/prestamos')
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .send({
        lectorId: lector,
        codigoEjemplar: codigo,
        fechaPrestamo: diaRelativo(-2),
      })
      .expect(400);
    expect(
      (sinMotivo.body as { errors: Record<string, string[]> }).errors
        .motivoContingencia,
    ).toBeDefined();
    await http()
      .post('/prestamos')
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .send({
        lectorId: lector,
        codigoEjemplar: codigo,
        fechaPrestamo: diaRelativo(-30),
        motivoContingencia: 'Corte de internet en la biblioteca',
      })
      .expect(400);

    const p = await http()
      .post('/prestamos')
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .send({
        lectorId: lector,
        codigoEjemplar: codigo,
        fechaPrestamo: diaRelativo(-2),
        motivoContingencia: 'Corte de internet en la biblioteca',
      })
      .expect(201);
    expect((p.body as PrestamoResponseDto).fechaPrestamo).toBe(diaRelativo(-2));

    await http()
      .patch(`/prestamos/${(p.body as PrestamoResponseDto).id}/devolucion`)
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .send({
        fechaDevuelto: diaRelativo(-1),
        motivoContingencia: 'Corte de internet, anotado en la planilla',
      })
      .expect(200);
    const [fila]: Array<{ fecha_devuelto: string; nota_contingencia: string }> =
      await dataSource.query(
        `SELECT to_char(fecha_devuelto, 'YYYY-MM-DD') AS fecha_devuelto, nota_contingencia
           FROM prestamos WHERE id = $1`,
        [(p.body as PrestamoResponseDto).id],
      );
    expect(fila.fecha_devuelto).toBe(diaRelativo(-1));
    expect(fila.nota_contingencia).toMatch(/^Préstamo del .*\nDevolución del /);
  });

  it('indicadores: agrega el periodo pedido y valida las fechas', async () => {
    // Periodo histórico propio (2001), sin préstamos de otras suites.
    const lector = await lectorId(0);
    const ejemplar = await nuevoEjemplar(3);
    await dataSource.query(
      `INSERT INTO prestamos (lector_id, ejemplar_id, fecha_prestamo, fecha_devolucion, fecha_devuelto, estado)
       SELECT $1, e.id, f.p::date, f.d::date, f.r::date, 'DEVUELTO'
         FROM ejemplares e,
              (VALUES ('2001-03-05', '2001-03-08', '2001-03-08'),
                      ('2001-03-12', '2001-03-15', '2001-03-19'),
                      ('2001-05-02', '2001-05-07', '2001-05-04')) AS f(p, d, r)
        WHERE e.codigo = $2`,
      [lector, ejemplar],
    );

    const r = await http()
      .get('/reportes/indicadores')
      .query({ desde: '2001-03-01', hasta: '2001-05-31' })
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .expect(200);
    expect((r.body as IndicadoresDto).kpis).toMatchObject({
      prestamos: 3,
      lectoresAtendidos: 1,
      devueltos: 3,
      devueltosConAtraso: 1,
      tasaAtraso: 33.3,
    });
    expect((r.body as IndicadoresDto).porMes).toEqual([
      { mes: '2001-03', prestamos: 2, devueltos: 2, conAtraso: 1 },
      { mes: '2001-04', prestamos: 0, devueltos: 0, conAtraso: 0 },
      { mes: '2001-05', prestamos: 1, devueltos: 1, conAtraso: 0 },
    ]);
    expect((r.body as IndicadoresDto).obrasMasPedidas[0]).toMatchObject({
      id: obraId,
      prestamos: 3,
    });
    expect((r.body as IndicadoresDto).lectoresMasActivos[0]).toMatchObject({
      dni: `****${dni(0).slice(-4)}`,
      codigo: cui(0),
      prestamos: 3,
      conAtraso: 1,
    });

    await http()
      .get('/reportes/indicadores')
      .query({ desde: '2001-06-01', hasta: '2001-05-01' })
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(400);
    const xlsx = await http()
      .get('/reportes/indicadores.xlsx')
      .query({ desde: '2001-03-01', hasta: '2001-05-31' })
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(200);
    expect(xlsx.headers['content-disposition']).toContain(
      'indicadores-2001-03-01-a-2001-05-31.xlsx',
    );
  });
});
