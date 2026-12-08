import { DataSource } from 'typeorm';
import dataSource from '../data-source';

/**
 * Vacía los datos de la biblioteca (préstamos, desbloqueos, lectores,
 * ejemplares, obras y secuencias de códigos) y conserva las cuentas del
 * personal. Sirve para cambiar los datos de demostración por otros o para
 * empezar con los datos reales (ADR-022).
 *
 * Es irreversible: exige CONFIRMAR_BORRADO con el nombre de la base, y
 * muestra antes cuánto se va a borrar. Haga un respaldo primero.
 * Uso: CONFIRMAR_BORRADO=<nombre de la base> npm run datos:limpiar
 */
const TABLAS = [
  'prestamos',
  'desbloqueos_lector',
  'lectores',
  'ejemplares',
  'obras',
  'secuencias_codigo',
] as const;

async function contar(ds: DataSource): Promise<Record<string, number>> {
  const conteo: Record<string, number> = {};
  for (const tabla of TABLAS) {
    const [{ total }] = await ds.query<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM ${tabla}`,
    );
    conteo[tabla] = total;
  }
  return conteo;
}

async function main() {
  const ds = await dataSource.initialize();
  try {
    const [{ base }] = await ds.query<{ base: string }[]>(
      'SELECT current_database() AS base',
    );
    const antes = await contar(ds);
    console.log(`[datos:limpiar] Base «${base}»:`, antes);
    if (process.env.CONFIRMAR_BORRADO !== base) {
      console.error(
        `[datos:limpiar] No se borró nada. Para confirmar, defina CONFIRMAR_BORRADO=${base}`,
      );
      process.exitCode = 1;
      return;
    }
    await ds.transaction(async (m) => {
      // Un solo TRUNCATE respeta las claves foráneas entre estas tablas.
      await m.query(`TRUNCATE ${TABLAS.join(', ')}`);
    });
    console.log('[datos:limpiar] Listo:', await contar(ds));
    console.log('[datos:limpiar] Las cuentas del personal se conservaron.');
  } finally {
    await ds.destroy();
  }
}

void main();
