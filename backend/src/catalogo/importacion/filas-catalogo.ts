import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CrearObraDto } from '../dto/crear-obra.dto';
import { erroresDeFechasObra } from '../obras.service';
import {
  ArchivoInvalidoError,
  type Celda,
  type Tabla,
} from '../../common/importacion/lector-archivo';

/** Columnas de la plantilla, en orden. El encabezado es lo que ve el Bibliotecario. */
export const COLUMNAS = [
  {
    campo: 'titulo',
    encabezado: 'Título',
    nota: 'Obligatorio. Hasta 255 caracteres.',
    ancho: 45,
  },
  {
    campo: 'autores',
    encabezado: 'Autores',
    nota: 'Obligatorio. Si son varios, sepárelos con punto y coma (;).',
    ancho: 35,
  },
  {
    campo: 'categoria',
    encabezado: 'Categoría',
    nota: 'Obligatorio. Elija una de la lista o escriba una nueva.',
    ancho: 26,
  },
  {
    campo: 'fechaPublicacion',
    encabezado: 'Fecha de publicación',
    nota: 'Obligatorio. Puede ser solo el año (2011) o la fecha (15/04/2011).',
    ancho: 20,
  },
  {
    campo: 'anioEdicion',
    encabezado: 'Año de edición',
    nota: 'Opcional. Si lo deja vacío se usa el año de publicación.',
    ancho: 15,
  },
  {
    campo: 'volumen',
    encabezado: 'Volumen',
    nota: 'Opcional. Solo para obras en varios tomos (1, 2, 3…).',
    ancho: 10,
  },
  {
    campo: 'cantidad',
    encabezado: 'Ejemplares',
    nota: 'Opcional. Cantidad de copias físicas; si lo deja vacío, 1.',
    ancho: 12,
  },
] as const;

export type CampoImportacion = (typeof COLUMNAS)[number]['campo'];

const OBLIGATORIAS: CampoImportacion[] = [
  'titulo',
  'autores',
  'categoria',
  'fechaPublicacion',
];

/** Minúsculas, sin tildes, sin paréntesis ni signos. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** Otros nombres de columna que se aceptan (Excel propios, sistemas anteriores). */
const ALIAS: Record<CampoImportacion, string[]> = {
  titulo: ['titulo', 'title', 'nombre de la obra', 'obra', 'libro'],
  autores: ['autores', 'autor', 'autor es', 'author', 'authors'],
  categoria: ['categoria', 'materia', 'area', 'tema', 'genero', 'seccion'],
  fechaPublicacion: [
    'fecha de publicacion',
    'fecha publicacion',
    'publicacion',
    'ano de publicacion',
    'anio de publicacion',
    'ano publicacion',
    'fecha',
  ],
  anioEdicion: [
    'ano de edicion',
    'anio de edicion',
    'ano edicion',
    'anio edicion',
    'edicion',
  ],
  volumen: ['volumen', 'vol', 'tomo'],
  cantidad: [
    'ejemplares',
    'cantidad',
    'cantidad de ejemplares',
    'n de ejemplares',
    'nro de ejemplares',
    'copias',
    'stock',
  ],
};

const CAMPO_POR_ALIAS = new Map<string, CampoImportacion>(
  Object.entries(ALIAS).flatMap(([campo, alias]) =>
    alias.map((a) => [a, campo as CampoImportacion] as const),
  ),
);

export function campoDeEncabezado(texto: string): CampoImportacion | null {
  return CAMPO_POR_ALIAS.get(normalizar(texto)) ?? null;
}

const texto = (c: Celda | undefined): string =>
  c instanceof Date ? c.toISOString().slice(0, 10) : (c ?? '').trim();

/**
 * Busca el encabezado en las primeras filas (puede haber un título encima)
 * y devuelve la posición de cada columna reconocida.
 */
export function ubicarEncabezado(tabla: Tabla): {
  filaEncabezado: number;
  columnas: Map<CampoImportacion, number>;
} {
  for (let f = 0; f < Math.min(tabla.length, 10); f++) {
    const columnas = new Map<CampoImportacion, number>();
    tabla[f].forEach((celda, i) => {
      const campo = campoDeEncabezado(texto(celda));
      if (campo && !columnas.has(campo)) columnas.set(campo, i);
    });
    if (columnas.size >= 3) {
      const faltan = OBLIGATORIAS.filter((c) => !columnas.has(c));
      if (faltan.length) {
        const nombres = faltan.map(
          (c) => COLUMNAS.find((col) => col.campo === c)!.encabezado,
        );
        throw new ArchivoInvalidoError(
          `Faltan columnas obligatorias: ${nombres.join(', ')}. Use la plantilla del catálogo`,
        );
      }
      return { filaEncabezado: f, columnas };
    }
  }
  throw new ArchivoInvalidoError(
    'No se encontró el encabezado (Título, Autores, Categoría, Fecha de publicación). Use la plantilla del catálogo',
  );
}

const FECHA_ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const FECHA_DMA = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
const MES_ANIO = /^(\d{1,2})[/.-](\d{4})$/;
const SOLO_ANIO = /^(\d{4})(?:\.0+)?$/;

function armarFecha(a: number, m: number, d: number): string | null {
  const fecha = new Date(Date.UTC(a, m - 1, d));
  const iso = fecha.toISOString().slice(0, 10);
  return fecha.getUTCFullYear() === a &&
    fecha.getUTCMonth() === m - 1 &&
    fecha.getUTCDate() === d
    ? iso
    : null;
}

/**
 * Fecha de publicación en los formatos que usa una biblioteca: solo el año
 * (lo más común en la ficha), mes/año, DD/MM/AAAA o AAAA-MM-DD.
 */
export function normalizarFecha(
  celda: Celda | undefined,
): { fecha: string; completada: boolean } | null {
  if (celda instanceof Date) {
    return { fecha: celda.toISOString().slice(0, 10), completada: false };
  }
  const v = texto(celda);
  let m: RegExpMatchArray | null;
  if ((m = v.match(SOLO_ANIO))) {
    return { fecha: `${m[1]}-01-01`, completada: true };
  }
  if ((m = v.match(MES_ANIO))) {
    const f = armarFecha(Number(m[2]), Number(m[1]), 1);
    return f ? { fecha: f, completada: true } : null;
  }
  if ((m = v.match(FECHA_ISO))) {
    const f = armarFecha(Number(m[1]), Number(m[2]), Number(m[3]));
    return f ? { fecha: f, completada: false } : null;
  }
  if ((m = v.match(FECHA_DMA))) {
    const f = armarFecha(Number(m[3]), Number(m[2]), Number(m[1]));
    return f ? { fecha: f, completada: false } : null;
  }
  return null;
}

/** Entero escrito en una celda ("3", "3.0", " 3 "); null si está vacía, NaN si no es un número. */
function entero(celda: Celda | undefined): number | null {
  const v = texto(celda).replace(/\.0+$/, '');
  if (v === '') return null;
  return /^-?\d+$/.test(v) ? Number(v) : NaN;
}

export function separarAutores(valor: string): string[] {
  return valor
    .split(/[;|\n]/)
    .map((a) => a.trim().replace(/\s+/g, ' '))
    .filter(Boolean);
}

/** Fila del archivo ya convertida al formato del alta (o con sus errores). */
export interface FilaLeida {
  /** Número de fila tal como se ve en Excel. */
  fila: number;
  datos: CrearObraDto;
  errores: Record<string, string[]>;
  avisos: string[];
}

const ETIQUETA: Record<string, string> = Object.fromEntries(
  COLUMNAS.map((c) => [c.campo, c.encabezado]),
);

const PRIMERO = ['isNotEmpty', 'arrayNotEmpty', 'isInt', 'isString', 'isArray'];
const prioridad = (restriccion: string) => {
  const i = PRIMERO.indexOf(restriccion);
  return i === -1 ? PRIMERO.length : i;
};

/** Convierte una fila y la valida con las mismas reglas que el formulario (HU-002). */
export async function leerFila(
  celdas: Celda[],
  columnas: Map<CampoImportacion, number>,
  fila: number,
  ahora: Date = new Date(),
): Promise<FilaLeida> {
  const celda = (campo: CampoImportacion) => {
    const i = columnas.get(campo);
    return i === undefined ? undefined : celdas[i];
  };
  const errores: Record<string, string[]> = {};
  const avisos: string[] = [];
  const agregarError = (campo: string, mensaje: string) => {
    (errores[campo] ??= []).push(mensaje);
  };

  const fecha = texto(celda('fechaPublicacion'))
    ? normalizarFecha(celda('fechaPublicacion'))
    : null;
  if (texto(celda('fechaPublicacion')) && !fecha) {
    agregarError(
      'fechaPublicacion',
      'La fecha de publicación debe ser un año (2011) o una fecha (15/04/2011)',
    );
  }
  if (fecha?.completada) {
    avisos.push(
      `Fecha de publicación registrada como ${fecha.fecha.split('-').reverse().join('/')}`,
    );
  }

  let anioEdicion = entero(celda('anioEdicion'));
  if (anioEdicion === null && fecha) {
    anioEdicion = Number(fecha.fecha.slice(0, 4));
    avisos.push('Año de edición tomado del año de publicación');
  }
  const volumen = entero(celda('volumen'));
  const cantidad = entero(celda('cantidad')) ?? 1;

  const plano = {
    titulo: texto(celda('titulo')).replace(/\s+/g, ' '),
    categoria: texto(celda('categoria')).replace(/\s+/g, ' '),
    autores: separarAutores(texto(celda('autores'))),
    fechaPublicacion: fecha?.fecha ?? '',
    anioEdicion: anioEdicion ?? undefined,
    volumen: volumen ?? undefined,
    cantidad,
  };
  const datos = plainToInstance(CrearObraDto, plano);
  for (const e of await validate(datos)) {
    // Un error de formato de la fecha ya se explicó arriba con más detalle.
    if (e.property === 'fechaPublicacion' && errores.fechaPublicacion) continue;
    // Primero «obligatorio» y «tipo»: son los mensajes que explican el problema.
    const restricciones = Object.entries(e.constraints ?? {}).sort(
      ([a], [b]) => prioridad(a) - prioridad(b),
    );
    for (const [, mensaje] of restricciones) {
      agregarError(e.property, mensaje);
    }
  }
  // Sin fecha válida, el año de edición vacío se completará al corregirla.
  if (errores.fechaPublicacion && !texto(celda('anioEdicion'))) {
    delete errores.anioEdicion;
  }
  if (!errores.fechaPublicacion && !errores.anioEdicion && fecha) {
    for (const [campo, mensajes] of Object.entries(
      erroresDeFechasObra(fecha.fecha, datos.anioEdicion, ahora),
    )) {
      mensajes.forEach((m) => agregarError(campo, m));
    }
  }
  return { fila, datos, errores, avisos };
}

/** Errores de la fila en una lista legible: «Título: El título es obligatorio». */
export function erroresLegibles(errores: Record<string, string[]>): string[] {
  // Un mensaje por campo, como en el formulario: el primero es el más claro.
  return Object.entries(errores).map(
    ([campo, mensajes]) => `${ETIQUETA[campo] ?? campo}: ${mensajes[0]}`,
  );
}

export function esFilaVacia(celdas: Celda[] | undefined): boolean {
  return !celdas || celdas.every((c) => texto(c) === '');
}
