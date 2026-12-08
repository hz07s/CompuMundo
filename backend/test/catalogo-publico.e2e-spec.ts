import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import type {
  CatalogoPublicoDto,
  ObraPublicaDto,
} from '../src/catalogo/publico/catalogo-publico.dto';
import { hoyEnLima } from '../src/prestamos/dias-habiles.service';
import { createTestApp } from './utils/create-test-app';

/** ADR-023 · Catálogo público: sin sesión y sin datos personales. */
describe('ADR-023 Catálogo público (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  const marca = `Zpub${String(Date.now()).slice(-6)}`;
  const obras: Record<string, string> = {};
  let lectorId: string;
  const dni = `5${String(Date.now()).slice(-7)}`;

  const diaRelativo = (dias: number) => {
    const d = new Date(`${hoyEnLima()}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  };

  const buscar = (query: Record<string, string>) =>
    request(app.getHttpServer()).get('/publico/catalogo').query(query);

  const crearObra = async (
    clave: string,
    titulo: string,
    estados: Array<'DISPONIBLE' | 'PRESTADO'>,
    activo = true,
  ) => {
    const [{ id }]: Array<{ id: string }> = await dataSource.query(
      `INSERT INTO obras (titulo, categoria, autores, fecha_publicacion, anio_edicion, activo)
       VALUES ($1, $2, '{Niklaus Wirth}', '2000-01-01', 2000, $3) RETURNING id`,
      [titulo, `Cat ${marca}`, activo],
    );
    obras[clave] = id;
    for (const [i, estado] of estados.entries()) {
      await dataSource.query(
        `INSERT INTO ejemplares (obra_id, codigo, estado) VALUES ($1, $2, $3)`,
        [id, `${marca}-${clave}-${i}`.slice(0, 20), estado],
      );
    }
  };

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
    await crearObra('libre', `Algoritmos y estructuras ${marca}`, [
      'DISPONIBLE',
      'PRESTADO',
    ]);
    await crearObra('agotada', `Compiladores ${marca}`, ['PRESTADO']);
    await crearObra('baja', `Obra retirada ${marca}`, ['DISPONIBLE'], false);
    [{ id: lectorId }] = await dataSource.query(
      `INSERT INTO lectores (dni, nombres, apellidos, categoria, fecha_nacimiento)
       VALUES ($1, 'Secreta', 'Persona', 'ESTUDIANTE', '2000-01-01') RETURNING id`,
      [dni],
    );
    // El ejemplar de «Compiladores» vuelve en 3 días.
    await dataSource.query(
      `INSERT INTO prestamos (lector_id, ejemplar_id, fecha_prestamo, fecha_devolucion, estado)
       SELECT $1, e.id, $2, $3, 'VIGENTE' FROM ejemplares e WHERE e.obra_id = $4`,
      [lectorId, hoyEnLima(), diaRelativo(3), obras.agotada],
    );
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM prestamos WHERE lector_id = $1', [
      lectorId,
    ]);
    await dataSource.query('DELETE FROM lectores WHERE id = $1', [lectorId]);
    await dataSource.query('DELETE FROM ejemplares WHERE obra_id = ANY($1)', [
      Object.values(obras),
    ]);
    await dataSource.query('DELETE FROM obras WHERE id = ANY($1)', [
      Object.values(obras),
    ]);
    await app.close();
  });

  it('responde sin sesión, con disponibilidad y sin datos personales ni códigos', async () => {
    const res = await buscar({ q: marca.toLowerCase() }).expect(200);
    const cuerpo = res.body as CatalogoPublicoDto;

    expect(cuerpo.total).toBe(2);
    expect(cuerpo.data.map((o) => o.titulo)).toEqual([
      `Algoritmos y estructuras ${marca}`,
      `Compiladores ${marca}`,
    ]);
    expect(cuerpo.data[0]).toMatchObject({
      ejemplares: 2,
      disponibles: 1,
      proximaDevolucion: null,
    });
    expect(cuerpo.data[1]).toMatchObject({
      ejemplares: 1,
      disponibles: 0,
      proximaDevolucion: diaRelativo(3),
    });
    const texto = JSON.stringify(cuerpo);
    expect(texto).not.toContain(dni);
    expect(texto).not.toContain('Secreta');
    expect(texto).not.toContain(`${marca}-libre`);
  });

  it('busca sin tildes por varias palabras y filtra solo disponibles', async () => {
    const porAutor = await buscar({ q: `wirth ${marca}` }).expect(200);
    expect((porAutor.body as CatalogoPublicoDto).total).toBe(2);

    const libres = await buscar({ q: marca, disponibles: 'true' }).expect(200);
    expect(
      (libres.body as CatalogoPublicoDto).data.map((o: ObraPublicaDto) => o.id),
    ).toEqual([obras.libre]);
  });

  it('lista las categorías y rechaza parámetros inválidos', async () => {
    const categorias = await request(app.getHttpServer())
      .get('/publico/catalogo/categorias')
      .expect(200);
    expect(categorias.body as string[]).toContain(`Cat ${marca}`);

    await buscar({ disponibles: 'quizas' }).expect(400);
    await buscar({ limit: '500' }).expect(400);
  });
});
