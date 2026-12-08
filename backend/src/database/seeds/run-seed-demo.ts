import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource, EntityManager } from 'typeorm';
import { AppModule } from '../../app.module';
import { PasswordService } from '../../auth/password.service';
import {
  DiasHabilesService,
  hoyEnLima,
} from '../../prestamos/dias-habiles.service';
import {
  APELLIDOS,
  JUSTIFICACIONES,
  MOTIVOS_DESBLOQUEO,
  NOMBRES_HOMBRE,
  NOMBRES_MUJER,
  OBRAS_DEMO,
} from './datos-demo';

/**
 * Seed de demostración: simula los semestres 2026-A y 2026-B de la
 * biblioteca de la Escuela Profesional de Ingeniería de Sistemas (catálogo,
 * lectores con código universitario, préstamos, renovaciones, devoluciones,
 * morosidad y desbloqueos) respetando las reglas del sistema: RN-01 (3 días
 * hábiles), RN-02 (advertencia, bloqueo y desbloqueo), RN-08 (un préstamo
 * activo por lector), RN-09 (apoderado del menor), RN-10 (una renovación) y
 * P-24 (códigos CEDIS-AAAA-NNNNNN).
 *
 * Solo corre sobre una base sin obras, para no mezclarse con datos reales.
 * Uso: DEMO_PASSWORD=<clave de los bibliotecarios> npm run seed:demo
 */

const INICIO_CARGA = '2026-03-23';
/** Inicio de clases del semestre 2026-A (supuesto de la demo). */
const INICIO_PRESTAMOS = '2026-04-06';
/** Inicio del semestre 2026-B: nuevos lectores y más préstamos. */
const INICIO_SEMESTRE_B = '2026-09-01';
/** Vacaciones entre semestres: casi no hay movimiento. */
const VACACIONES = ['2026-08-03', '2026-08-28'] as const;
const ESCUELA = 'Ingeniería de Sistemas';
const BIBLIOTECARIOS = ['rquispe', 'jmedina'];

/** PRNG determinista (mulberry32): la misma base sale igual en cada corrida. */
function crearAzar(semilla: number) {
  let s = semilla;
  const azar = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entero = (min: number, max: number) =>
    min + Math.floor(azar() * (max - min + 1));
  const elegir = <T>(lista: readonly T[]): T =>
    lista[entero(0, lista.length - 1)];
  const ponderado = <T>(lista: readonly T[], peso: (x: T) => number): T => {
    const total = lista.reduce((s2, x) => s2 + peso(x), 0);
    let r = azar() * total;
    for (const x of lista) {
      r -= peso(x);
      if (r <= 0) return x;
    }
    return lista[lista.length - 1];
  };
  return { azar, entero, elegir, ponderado };
}

const z = crearAzar(2026);

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Marca temporal de Lima en horario de atención del CEDIS. */
function enHorario(fecha: string, desde = 7.75, hasta = 16.5): Date {
  const minutos = Math.floor((desde + z.azar() * (hasta - desde)) * 60);
  const hh = String(Math.floor(minutos / 60)).padStart(2, '0');
  const mm = String(minutos % 60).padStart(2, '0');
  const ss = String(z.entero(0, 59)).padStart(2, '0');
  return new Date(`${fecha}T${hh}:${mm}:${ss}-05:00`);
}

function edadAl(nacimiento: string, fecha: string): number {
  const [a, m, d] = nacimiento.split('-').map(Number);
  const [fa, fm, fd] = fecha.split('-').map(Number);
  return fa - a - (fm < m || (fm === m && fd < d) ? 1 : 0);
}

type Categoria = 'ESTUDIANTE' | 'DOCENTE' | 'ADMINISTRATIVO';

interface LectorSim {
  id: string;
  categoria: Categoria;
  alta: string;
  /** Propensión a devolver tarde. */
  tardanza: number;
  /** Frecuencia relativa con que visita el CEDIS. */
  asiduidad: number;
  ocupadoHasta: string | null;
  tardiasSeguidas: number;
  bloqueadoDesde: string | null;
  desbloqueoPrevisto: string | null;
  fila: Record<string, unknown>;
}

interface EjemplarSim {
  id: string;
  obra: (typeof OBRAS_DEMO)[number];
  alta: string;
  prestadoHasta: string | null;
  fila: Record<string, unknown>;
}

async function insertar(
  m: EntityManager,
  tabla: string,
  filas: Record<string, unknown>[],
): Promise<void> {
  if (filas.length === 0) return;
  const columnas = Object.keys(filas[0]);
  for (let i = 0; i < filas.length; i += 200) {
    const lote = filas.slice(i, i + 200);
    const valores: unknown[] = [];
    const tuplas = lote.map((f) => {
      const marcas = columnas.map((c) => {
        valores.push(f[c]);
        return `$${valores.length}`;
      });
      return `(${marcas.join(', ')})`;
    });
    await m.query(
      `INSERT INTO "${tabla}" (${columnas.map((c) => `"${c}"`).join(', ')}) VALUES ${tuplas.join(', ')}`,
      valores,
    );
  }
}

async function main() {
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 8) {
    console.error(
      '[seed:demo] Defina DEMO_PASSWORD (8+ caracteres) para los bibliotecarios',
    );
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const ds = app.get(DataSource);
    const habiles = app.get(DiasHabilesService);
    const passwords = app.get(PasswordService);
    const hoy = hoyEnLima();
    const ayer = sumarDias(hoy, -1);

    const [{ total }] = await ds.query<{ total: number }[]>(
      'SELECT count(*)::int AS total FROM obras',
    );
    if (total > 0) {
      console.log(`[seed:demo] La base ya tiene ${total} obras, seed omitido`);
      return;
    }
    const [admin] = await ds.query<{ id: string }[]>(
      `SELECT id FROM usuarios WHERE rol = 'ADMINISTRADOR' AND activo ORDER BY creado_en LIMIT 1`,
    );
    if (!admin) {
      console.error(
        '[seed:demo] Falta el Administrador: ejecute antes npm run seed',
      );
      process.exitCode = 1;
      return;
    }

    await ds.transaction(async (m) => {
      // ── Personal ────────────────────────────────────────────────
      const hash = await passwords.hash(password);
      const personal: string[] = [];
      for (const nombre of BIBLIOTECARIOS) {
        const [fila] = await m.query<{ id: string }[]>(
          `INSERT INTO usuarios (nombre_usuario, password_hash, rol, activo, creado_por, actualizado_por, creado_en, actualizado_en)
           VALUES ($1, $2, 'BIBLIOTECARIO', true, $3, $3, $4, $4)
           ON CONFLICT (nombre_usuario) DO UPDATE SET activo = true
           RETURNING id`,
          [nombre, hash, admin.id, enHorario(INICIO_CARGA, 8, 9)],
        );
        personal.push(fila.id);
      }
      // La titular atiende la mayoría; el auxiliar cubre las tardes.
      const atiende = (fecha: Date) =>
        fecha.getUTCHours() - 5 >= 13 && z.azar() < 0.7
          ? personal[1]
          : personal[0];

      // ── Catálogo ────────────────────────────────────────────────
      const diasCarga = [] as string[];
      for (let d = INICIO_CARGA; d < INICIO_PRESTAMOS; d = sumarDias(d, 1)) {
        if (habiles.esHabil(new Date(`${d}T12:00:00Z`))) diasCarga.push(d);
      }
      const obrasFilas: Record<string, unknown>[] = [];
      const ejemplares: EjemplarSim[] = [];
      const altas = OBRAS_DEMO.map((obra, i) => ({
        obra,
        alta:
          obra.alta ??
          diasCarga[Math.floor((i / OBRAS_DEMO.length) * diasCarga.length)],
      })).sort((a, b) => a.alta.localeCompare(b.alta));
      let secuencial = 0;
      for (const { obra, alta } of altas) {
        const creado = enHorario(alta);
        const id = randomUUID();
        obrasFilas.push({
          id,
          titulo: obra.titulo,
          categoria: obra.categoria,
          autores: obra.autores,
          fecha_publicacion: obra.fecha,
          volumen: obra.volumen ?? null,
          anio_edicion: Number(obra.fecha.slice(0, 4)),
          activo: true,
          creado_por: personal[0],
          actualizado_por: personal[0],
          creado_en: creado,
          actualizado_en: creado,
        });
        for (let k = 0; k < obra.ejemplares; k++) {
          secuencial += 1;
          ejemplares.push({
            id: randomUUID(),
            obra,
            alta,
            prestadoHasta: null,
            fila: {
              obra_id: id,
              codigo: `CEDIS-2026-${String(secuencial).padStart(6, '0')}`,
              estado: 'DISPONIBLE',
              activo: true,
              creado_por: personal[0],
              actualizado_por: personal[0],
              creado_en: creado,
              actualizado_en: creado,
            },
          });
        }
      }

      // ── Lectores ────────────────────────────────────────────────
      const dnis = new Set<string>();
      const dni = (prefijos: string[]) => {
        let v: string;
        do {
          v = z.elegir(prefijos) + String(z.entero(0, 999999)).padStart(6, '0');
        } while (dnis.has(v));
        dnis.add(v);
        return v;
      };
      const lectores: LectorSim[] = [];
      const perfiles: [Categoria, number][] = [
        ['ESTUDIANTE', 150],
        ['DOCENTE', 18],
        ['ADMINISTRATIVO', 5],
      ];
      const codigos = new Set<string>();
      // CUI de la UNSA: año de ingreso + 4 dígitos (supuesto de la demo).
      const cui = (ingreso: number) => {
        let v: string;
        do {
          v = `${ingreso}${String(z.entero(0, 9999)).padStart(4, '0')}`;
        } while (codigos.has(v));
        codigos.add(v);
        return v;
      };
      for (const [categoria, cantidad] of perfiles) {
        for (let i = 0; i < cantidad; i++) {
          const mujer = z.azar() < (categoria === 'DOCENTE' ? 0.6 : 0.52);
          const nombres = z.elegir(mujer ? NOMBRES_MUJER : NOMBRES_HOMBRE);
          const paterno = z.elegir(APELLIDOS);
          let materno = z.elegir(APELLIDOS);
          while (materno === paterno) materno = z.elegir(APELLIDOS);
          // La mayoría se registra al empezar el 2026-A con la nómina;
          // otros al iniciar el 2026-B o durante el semestre.
          const r = z.azar();
          const alta =
            r < 0.65
              ? sumarDias(INICIO_PRESTAMOS, z.entero(-7, 3))
              : r < 0.85
                ? sumarDias(INICIO_SEMESTRE_B, z.entero(-3, 5))
                : sumarDias(INICIO_PRESTAMOS, z.entero(5, 230));
          // Estudiantes de 17 a 26 años; los de 17 son ingresantes 2026.
          const anioNacimiento =
            categoria === 'ESTUDIANTE'
              ? z.ponderado(
                  [2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007, 2008, 2009],
                  (a) => (a <= 2001 ? 1 : a === 2009 ? 1 : 3),
                )
              : z.entero(1962, 1994);
          const nacimiento = `${anioNacimiento}-${String(z.entero(1, 12)).padStart(2, '0')}-${String(z.entero(1, 28)).padStart(2, '0')}`;
          const ingreso = Math.min(2026, Math.max(2018, anioNacimiento + 18));
          const menor = edadAl(nacimiento, alta) < 18;
          const apoderado = menor
            ? `${z.elegir(z.azar() < 0.5 ? NOMBRES_MUJER : NOMBRES_HOMBRE)} ${paterno} ${z.elegir(APELLIDOS)}`
            : null;
          const creado = enHorario(alta);
          const atendio = atiende(creado);
          lectores.push({
            id: randomUUID(),
            categoria,
            alta,
            tardanza: z.azar() < 0.15 ? 0.45 : z.azar() < 0.5 ? 0.12 : 0.05,
            asiduidad:
              categoria === 'ESTUDIANTE'
                ? z.ponderado([0.5, 1, 2, 4], (x) => (x === 4 ? 1 : 3))
                : z.ponderado([0.3, 1, 2], (x) => (x === 0.3 ? 2 : 1)),
            ocupadoHasta: null,
            tardiasSeguidas: 0,
            bloqueadoDesde: null,
            desbloqueoPrevisto: null,
            fila: {
              dni: menor
                ? dni(['72', '73', '74', '75', '76', '77', '78', '79'])
                : categoria === 'ESTUDIANTE'
                  ? dni(['70', '71', '72'])
                  : dni(['29', '30', '40', '41', '42', '43', '44', '45', '46']),
              codigo: categoria === 'ESTUDIANTE' ? cui(ingreso) : null,
              escuela: ESCUELA,
              nombres,
              apellidos: `${paterno} ${materno}`,
              categoria,
              fecha_nacimiento: nacimiento,
              apoderado_dni: menor
                ? dni(['29', '40', '41', '42', '43', '44'])
                : null,
              apoderado_nombre: apoderado,
              consentimiento_apoderado: menor,
              activo: true,
              creado_por: atendio,
              actualizado_por: atendio,
              creado_en: creado,
              actualizado_en: creado,
            },
          });
        }
      }

      // ── Simulación diaria de préstamos ──────────────────────────
      const prestamos: Record<string, unknown>[] = [];
      const desbloqueos: Record<string, unknown>[] = [];
      const activos = new Map<
        string,
        {
          lector: LectorSim;
          ej: EjemplarSim;
          fila: Record<string, unknown>;
          devuelve: string;
        }
      >();

      const intensidad = (fecha: string): number => {
        if (fecha >= VACACIONES[0] && fecha <= VACACIONES[1]) return 0.15;
        const mes = Number(fecha.slice(5, 7));
        return (
          // Picos en parciales (junio, octubre) y finales (julio, noviembre).
          {
            4: 0.8,
            5: 1.0,
            6: 1.2,
            7: 1.25,
            8: 0.7,
            9: 0.9,
            10: 1.2,
            11: 1.3,
            12: 1.0,
          }[mes] ?? 1
        );
      };

      for (let d = INICIO_PRESTAMOS; d <= ayer; d = sumarDias(d, 1)) {
        if (!habiles.esHabil(new Date(`${d}T12:00:00Z`))) continue;

        // Devoluciones del día.
        for (const [id, act] of activos) {
          if (act.devuelve !== d) continue;
          const momento = enHorario(d);
          const tarde = d > (act.fila.fecha_devolucion as string);
          Object.assign(act.fila, {
            estado: 'DEVUELTO',
            fecha_devuelto: d,
            actualizado_por: atiende(momento),
            actualizado_en: momento,
          });
          act.ej.prestadoHasta = null;
          act.lector.ocupadoHasta = null;
          act.lector.tardiasSeguidas = tarde
            ? act.lector.tardiasSeguidas + 1
            : 0;
          if (act.lector.tardiasSeguidas >= 2) {
            act.lector.bloqueadoDesde = d;
            // Algunos regularizan pronto; otros siguen bloqueados.
            act.lector.desbloqueoPrevisto =
              z.azar() < 0.75 ? sumarDias(d, z.entero(2, 20)) : null;
          }
          activos.delete(id);
        }

        // Desbloqueos del Administrador.
        for (const l of lectores) {
          if (
            l.bloqueadoDesde &&
            l.desbloqueoPrevisto &&
            l.desbloqueoPrevisto <= d
          ) {
            desbloqueos.push({
              lector_id: l.id,
              motivo: z.elegir(MOTIVOS_DESBLOQUEO),
              desbloqueado_por: admin.id,
              creado_en: enHorario(d, 8, 12),
            });
            l.bloqueadoDesde = null;
            l.desbloqueoPrevisto = null;
            l.tardiasSeguidas = 0;
          }
        }

        // Préstamos nuevos.
        const cuantos = Math.round((3 + z.azar() * 5) * intensidad(d));
        for (let n = 0; n < cuantos; n++) {
          const candidatos = lectores.filter(
            (l) => l.alta <= d && !l.ocupadoHasta && !l.bloqueadoDesde,
          );
          if (candidatos.length === 0) break;
          const lector = z.ponderado(candidatos, (l) => l.asiduidad);
          const disponibles = ejemplares.filter(
            (e) =>
              e.alta <= d &&
              !e.prestadoHasta &&
              (e.obra.publico === 'todos' ||
                (e.obra.publico === 'docente') ===
                  (lector.categoria !== 'ESTUDIANTE')),
          );
          if (disponibles.length === 0) continue;
          const ej = z.ponderado(disponibles, (e) => e.obra.peso);

          const creado = enHorario(d);
          let vence = habiles.sumar(d);
          // RN-10: algunos renuevan el último día del plazo (una sola vez).
          const renueva = z.azar() < 0.12 && vence < hoy;
          const plazoOriginal = vence;
          if (renueva) vence = habiles.sumar(plazoOriginal);
          // ¿Cuándo devolverá? A tiempo, tarde o todavía no.
          const tarde = z.azar() < lector.tardanza;
          let devuelve = tarde
            ? sumarDias(
                vence,
                z.azar() < 0.6 ? z.entero(1, 6) : z.entero(7, 30),
              )
            : renueva
              ? sumarDias(plazoOriginal, z.entero(1, 3))
              : sumarDias(d, z.entero(1, 3));
          if (devuelve > vence && !tarde) devuelve = vence;
          while (!habiles.esHabil(new Date(`${devuelve}T12:00:00Z`))) {
            devuelve = sumarDias(devuelve, 1);
          }
          const atendio = atiende(creado);
          const fila: Record<string, unknown> = {
            id: randomUUID(),
            lector_id: lector.id,
            ejemplar_id: ej.id,
            fecha_prestamo: d,
            fecha_devolucion: vence,
            fecha_devuelto: null,
            estado: 'VIGENTE',
            renovaciones: renueva ? 1 : 0,
            justificacion:
              lector.tardiasSeguidas === 1 ? z.elegir(JUSTIFICACIONES) : null,
            creado_por: atendio,
            actualizado_por: atendio,
            creado_en: creado,
            actualizado_en: creado,
          };
          prestamos.push(fila);
          lector.ocupadoHasta = devuelve;
          ej.prestadoHasta = devuelve;
          activos.set(fila.id as string, { lector, ej, fila, devuelve });
        }
      }

      // Lo que sigue prestado hoy: Vigente o Vencido (marcado por el cron, D-07).
      for (const { ej, fila } of activos.values()) {
        ej.fila.estado = 'PRESTADO';
        ej.fila.actualizado_por = fila.creado_por;
        ej.fila.actualizado_en = fila.creado_en;
        if ((fila.fecha_devolucion as string) < hoy) {
          fila.estado = 'VENCIDO';
          fila.actualizado_por = null;
          fila.actualizado_en = new Date(
            `${sumarDias(fila.fecha_devolucion as string, 1)}T00:05:00-05:00`,
          );
        }
      }

      // Bajas lógicas (RNF-07): ejemplares deteriorados y lectores retirados.
      const libres = ejemplares.filter(
        (e) => !e.prestadoHasta && e.obra.ejemplares > 2,
      );
      for (const e of [z.elegir(libres), z.elegir(libres)]) {
        const momento = enHorario(sumarDias(hoy, -z.entero(10, 40)));
        Object.assign(e.fila, {
          activo: false,
          actualizado_por: personal[0],
          actualizado_en: momento,
        });
      }
      const conPrestamo = new Set(
        [...activos.values()].map((a) => a.lector.id),
      );
      for (const l of lectores
        .filter((x) => x.categoria !== 'ESTUDIANTE' && !conPrestamo.has(x.id))
        .slice(0, 2)) {
        const momento = enHorario(sumarDias(hoy, -z.entero(15, 60)));
        Object.assign(l.fila, {
          activo: false,
          actualizado_por: admin.id,
          actualizado_en: momento,
        });
      }

      // ── Escritura ───────────────────────────────────────────────
      await insertar(m, 'obras', obrasFilas);
      await insertar(
        m,
        'ejemplares',
        ejemplares.map((e) => ({ id: e.id, ...e.fila })),
      );
      await insertar(
        m,
        'lectores',
        lectores.map((l) => ({ id: l.id, ...l.fila })),
      );
      await insertar(m, 'prestamos', prestamos);
      await insertar(m, 'desbloqueos_lector', desbloqueos);
      await m.query(
        `INSERT INTO secuencias_codigo (anio, ultimo) VALUES (2026, $1)
         ON CONFLICT (anio) DO UPDATE SET ultimo = GREATEST(secuencias_codigo.ultimo, EXCLUDED.ultimo)`,
        [secuencial],
      );

      const cuenta = (estado: string) =>
        prestamos.filter((p) => p.estado === estado).length;
      const tardias = prestamos.filter(
        (p) =>
          p.fecha_devuelto &&
          (p.fecha_devuelto as string) > (p.fecha_devolucion as string),
      ).length;
      console.log(
        [
          `[seed:demo] Bibliotecarios: ${BIBLIOTECARIOS.join(', ')}`,
          `[seed:demo] Obras: ${obrasFilas.length} · ejemplares: ${ejemplares.length} · lectores: ${lectores.length}`,
          `[seed:demo] Préstamos: ${prestamos.length} (devueltos ${cuenta('DEVUELTO')}, de ellos ${tardias} tarde; vigentes ${cuenta('VIGENTE')}; vencidos ${cuenta('VENCIDO')})`,
          `[seed:demo] Justificaciones: ${prestamos.filter((p) => p.justificacion).length} · desbloqueos: ${desbloqueos.length} · lectores bloqueados hoy: ${lectores.filter((l) => l.bloqueadoDesde).length}`,
        ].join('\n'),
      );
    });
  } finally {
    await app.close();
  }
}

void main();
