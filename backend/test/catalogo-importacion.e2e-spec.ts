import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { createTestApp } from './utils/create-test-app';
import { accessTokenDe, usuariosDePrueba } from './utils/usuarios-de-prueba';

interface VistaPrevia {
  resumen: Record<string, number>;
  filas: Array<{ fila: number; accion: string; errores: string[] }>;
}
interface Resultado {
  resumen: Record<string, number>;
  obras: Array<{ obraId: string; existente: boolean; codigos: string[] }>;
}

/**
 * ADR-021 · Carga masiva del catálogo desde Excel o CSV, exportaciones y
 * respaldo completo, contra la base de datos real.
 */
describe('Importación del catálogo y respaldos (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let tokenBiblio: string;
  let tokenAdmin: string;
  const usuarios = usuariosDePrueba('e2e-import');
  const marca = `e2e-import-${Date.now()}`;

  const csv = (...filas: string[]) =>
    Buffer.from(
      [
        'Título;Autores;Categoría;Fecha de publicación;Año de edición;Volumen;Ejemplares',
        ...filas,
      ].join('\r\n'),
      'utf8',
    );

  const subir = (ruta: string, archivo: Buffer, token = tokenBiblio) =>
    request(app.getHttpServer())
      .post(ruta)
      .set('Authorization', `Bearer ${token}`)
      .attach('archivo', archivo, 'catalogo.csv');

  const descargar = (ruta: string, token: string) =>
    request(app.getHttpServer())
      .get(ruta)
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((res, fin) => {
        const partes: Buffer[] = [];
        res.on('data', (p: Buffer) => partes.push(p));
        res.on('end', () => fin(null, Buffer.concat(partes)));
      });

  const libro = async (buffer: Buffer) => {
    const l = new ExcelJS.Workbook();
    await l.xlsx.load(buffer as unknown as ArrayBuffer);
    return l;
  };

  beforeAll(async () => {
    ({ app, dataSource } = await createTestApp());
    await usuarios.crear(app);
    tokenBiblio = await accessTokenDe(app, usuarios.biblio);
    tokenAdmin = await accessTokenDe(app, usuarios.admin);
  });

  afterAll(async () => {
    await dataSource.query(
      `DELETE FROM ejemplares WHERE obra_id IN (SELECT id FROM obras WHERE titulo LIKE $1)`,
      [`${marca}%`],
    );
    await dataSource.query('DELETE FROM obras WHERE titulo LIKE $1', [
      `${marca}%`,
    ]);
    await usuarios.borrar(app);
    await app.close();
  });

  it('la vista previa valida fila por fila y no guarda nada', async () => {
    const res = await subir(
      '/catalogo/importacion/vista-previa',
      csv(
        `${marca} Los ríos profundos;José María Arguedas;Literatura peruana;2011;;;2`,
        `${marca} Futuro;Autor;X;2099;;;1`,
      ),
    ).expect(201);
    const cuerpo = res.body as VistaPrevia;

    expect(cuerpo.resumen).toMatchObject({
      filas: 2,
      filasValidas: 1,
      filasConError: 1,
      obrasNuevas: 1,
      ejemplares: 2,
    });
    expect(cuerpo.filas[1]).toMatchObject({ fila: 3, accion: 'ERROR' });
    const [{ n }] = await dataSource.query<{ n: number }[]>(
      'SELECT count(*)::int AS n FROM obras WHERE titulo LIKE $1',
      [`${marca}%`],
    );
    expect(n).toBe(0);
  });

  it('importa las filas válidas con códigos CEDIS y, al repetir el archivo, solo agrega ejemplares', async () => {
    const archivo = csv(
      `${marca} Los ríos profundos;José María Arguedas;Literatura peruana;2011;;;2`,
      `${marca} Química;"Raymond Chang; Kenneth A. Goldsby";Ciencia;28/01/2013;2013;;1`,
    );
    const primera = (await subir('/catalogo/importacion', archivo).expect(201))
      .body as Resultado;

    expect(primera.obras).toHaveLength(2);
    expect(primera.obras[0].codigos).toHaveLength(2);
    for (const c of primera.obras.flatMap((o) => o.codigos)) {
      expect(c).toMatch(/^CEDIS-\d{4}-\d{6}$/);
    }

    const segunda = (await subir('/catalogo/importacion', archivo).expect(201))
      .body as Resultado;
    expect(segunda.resumen.obrasExistentes).toBe(2);
    expect(segunda.obras.every((o) => o.existente)).toBe(true);

    const detalle = await request(app.getHttpServer())
      .get(`/obras/${primera.obras[0].obraId}`)
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(200);
    expect(detalle.body).toMatchObject({
      totalEjemplares: 4,
      disponibilidad: 4,
    });
    const [obra] = await dataSource.query<{ creado_por: string }[]>(
      'SELECT creado_por FROM obras WHERE id = $1',
      [primera.obras[0].obraId],
    );
    expect(obra.creado_por).toBeTruthy();
  });

  it('acepta el Excel de la plantilla y el buscador lo encuentra sin tildes', async () => {
    const plantilla = await libro(
      (
        await descargar(
          '/catalogo/importacion/plantilla.xlsx',
          tokenBiblio,
        ).expect(200)
      ).body as Buffer,
    );
    plantilla
      .getWorksheet('Catálogo')!
      .addRow([
        `${marca} Álgebra`,
        'Aurelio Baldor',
        'Matemática',
        '2017',
        '',
        '',
        3,
      ]);
    const archivo = Buffer.from(await plantilla.xlsx.writeBuffer());

    await subir('/catalogo/importacion', archivo).expect(201);

    const busqueda = await request(app.getHttpServer())
      .get('/obras')
      .query({ q: `${marca} algebra` })
      .set('Authorization', `Bearer ${tokenBiblio}`)
      .expect(200);
    expect(busqueda.body).toMatchObject({ total: 1 });
  });

  it('un archivo sin las columnas obligatorias responde 400 con el detalle', async () => {
    const res = await subir(
      '/catalogo/importacion',
      Buffer.from('Título;Autores;Ejemplares\nX;Y;1'),
    ).expect(400);

    expect(res.body).toMatchObject({
      errors: { archivo: [expect.stringContaining('Faltan columnas')] },
    });
  });

  it('el Administrador no carga catálogo (403)', async () => {
    await subir('/catalogo/importacion', csv(), tokenAdmin).expect(403);
  });

  it('el Administrador descarga el respaldo completo y el Bibliotecario no', async () => {
    const res = await descargar('/respaldos/completo.xlsx', tokenAdmin).expect(
      200,
    );
    const respaldo = await libro(res.body as Buffer);

    expect(respaldo.getWorksheet('Obras')!.rowCount).toBeGreaterThan(1);
    await descargar('/respaldos/completo.xlsx', tokenBiblio).expect(403);
  });

  it('exporta el catálogo y el historial a Excel', async () => {
    const catalogo = await descargar(
      '/catalogo/exportacion.xlsx',
      tokenBiblio,
    ).expect(200);
    const historial = await descargar(
      '/prestamos/exportacion.xlsx?estado=VENCIDO',
      tokenAdmin,
    ).expect(200);

    expect(
      (await libro(catalogo.body as Buffer)).getWorksheet('Ejemplares'),
    ).toBeDefined();
    expect(
      (await libro(historial.body as Buffer)).getWorksheet('Préstamos'),
    ).toBeDefined();
  });
});
