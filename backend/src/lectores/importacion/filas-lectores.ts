import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  normalizar,
  textoCelda,
  type ColumnaImportacion,
} from '../../common/importacion/esquema';
import type { Celda } from '../../common/importacion/lector-archivo';
import { CrearLectorDto } from '../dto/crear-lector.dto';
import { CategoriaLector } from '../entities/lector.entity';

export type CampoLector =
  | 'dni'
  | 'apellidos'
  | 'nombres'
  | 'categoria'
  | 'fechaNacimiento'
  | 'codigo'
  | 'escuela'
  | 'apoderadoDni'
  | 'apoderadoNombre'
  | 'consentimientoApoderado';

const NOMBRE_CATEGORIA: Record<CategoriaLector, string> = {
  ESTUDIANTE: 'Estudiante',
  DOCENTE: 'Docente',
  ADMINISTRATIVO: 'Administrativo',
};

/** Columnas de la nómina de lectores, en el orden de la plantilla (ADR-022). */
export function columnasLectores(
  escuelas: string[] = [],
): ColumnaImportacion<CampoLector>[] {
  return [
    {
      campo: 'dni',
      encabezado: 'DNI',
      nota: 'Obligatorio. 8 dígitos; si Excel quitó el 0 inicial, se completa.',
      ancho: 12,
      alias: ['documento', 'nro documento', 'n documento', 'dni del lector'],
      obligatoria: true,
      comoTexto: true,
    },
    {
      campo: 'apellidos',
      encabezado: 'Apellidos',
      nota: 'Obligatorio. Apellido paterno y materno.',
      ancho: 28,
      alias: ['apellido', 'apellidos completos', 'ap paterno y materno'],
      obligatoria: true,
    },
    {
      campo: 'nombres',
      encabezado: 'Nombres',
      nota: 'Obligatorio.',
      ancho: 24,
      alias: ['nombre'],
      obligatoria: true,
    },
    {
      campo: 'categoria',
      encabezado: 'Categoría',
      nota: 'Obligatorio. Estudiante, Docente o Administrativo.',
      ancho: 16,
      alias: ['tipo', 'tipo de lector', 'condicion', 'rol'],
      obligatoria: true,
      lista: Object.values(NOMBRE_CATEGORIA),
    },
    {
      campo: 'fechaNacimiento',
      encabezado: 'Fecha de nacimiento',
      nota: 'Obligatorio. DD/MM/AAAA. Define si es menor de edad (RN-09).',
      ancho: 20,
      alias: ['nacimiento', 'fecha nacimiento', 'f nacimiento'],
      obligatoria: true,
      comoTexto: true,
    },
    {
      campo: 'codigo',
      encabezado: 'Código universitario',
      nota: 'Opcional. CUI o código institucional; no puede repetirse.',
      ancho: 20,
      alias: [
        'codigo',
        'cui',
        'cod universitario',
        'codigo de estudiante',
        'codigo alumno',
        'matricula',
      ],
      comoTexto: true,
    },
    {
      campo: 'escuela',
      encabezado: 'Escuela profesional',
      nota: 'Opcional. Escuela o dependencia del lector.',
      ancho: 28,
      alias: [
        'escuela',
        'programa',
        'programa de estudios',
        'carrera',
        'dependencia',
        'facultad',
      ],
      lista: escuelas,
    },
    {
      campo: 'apoderadoDni',
      encabezado: 'DNI del apoderado',
      nota: 'Solo si el lector es menor de 18 años.',
      ancho: 18,
      alias: ['dni apoderado'],
      comoTexto: true,
    },
    {
      campo: 'apoderadoNombre',
      encabezado: 'Apoderado',
      nota: 'Solo si es menor: nombre completo del apoderado.',
      ancho: 30,
      alias: ['nombre del apoderado', 'nombre apoderado'],
    },
    {
      campo: 'consentimientoApoderado',
      encabezado: 'Consentimiento firmado',
      nota: 'Solo si es menor: Sí cuando se recibió el consentimiento firmado (Ley 29733).',
      ancho: 22,
      alias: ['consentimiento', 'consentimiento del apoderado'],
      lista: ['Sí', 'No'],
    },
  ];
}

const CATEGORIA_POR_TEXTO: Record<string, CategoriaLector> = {
  estudiante: CategoriaLector.ESTUDIANTE,
  alumno: CategoriaLector.ESTUDIANTE,
  alumna: CategoriaLector.ESTUDIANTE,
  'estudiante de pregrado': CategoriaLector.ESTUDIANTE,
  pregrado: CategoriaLector.ESTUDIANTE,
  posgrado: CategoriaLector.ESTUDIANTE,
  tesista: CategoriaLector.ESTUDIANTE,
  docente: CategoriaLector.DOCENTE,
  profesor: CategoriaLector.DOCENTE,
  profesora: CategoriaLector.DOCENTE,
  'jefe de practica': CategoriaLector.DOCENTE,
  administrativo: CategoriaLector.ADMINISTRATIVO,
  administrativa: CategoriaLector.ADMINISTRATIVO,
  'personal administrativo': CategoriaLector.ADMINISTRATIVO,
  trabajador: CategoriaLector.ADMINISTRATIVO,
};

export function categoriaDeTexto(valor: string): CategoriaLector | null {
  const v = normalizar(valor);
  return (
    CATEGORIA_POR_TEXTO[v] ??
    Object.values(CategoriaLector).find((c) => c.toLowerCase() === v) ??
    null
  );
}

const FECHA_DMA = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;
const FECHA_ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/** Fecha de nacimiento: DD/MM/AAAA, AAAA-MM-DD o una fecha de Excel. */
export function fechaDeNacimiento(celda: Celda | undefined): string | null {
  if (celda instanceof Date) return celda.toISOString().slice(0, 10);
  const v = textoCelda(celda);
  let a: number, m: number, d: number;
  let r: RegExpMatchArray | null;
  if ((r = v.match(FECHA_DMA))) [d, m, a] = [+r[1], +r[2], +r[3]];
  else if ((r = v.match(FECHA_ISO))) [a, m, d] = [+r[1], +r[2], +r[3]];
  else return null;
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a &&
    f.getUTCMonth() === m - 1 &&
    f.getUTCDate() === d
    ? f.toISOString().slice(0, 10)
    : null;
}

/** Excel guarda el DNI como número y pierde los ceros iniciales (06123456 → 6123456). */
export function completarDni(valor: string): {
  dni: string;
  completado: boolean;
} {
  const v = valor.replace(/\s+/g, '').replace(/\.0+$/, '');
  if (/^\d{5,7}$/.test(v)) return { dni: v.padStart(8, '0'), completado: true };
  return { dni: v, completado: false };
}

const SI = new Set(['si', 's', 'x', '1', 'true', 'verdadero', 'yes']);

export interface FilaLectorLeida {
  fila: number;
  datos: CrearLectorDto;
  errores: Record<string, string[]>;
  avisos: string[];
}

/** Convierte una fila a los datos del alta y la valida con el mismo DTO de HU-003. */
export async function leerFilaLector(
  celdas: Celda[],
  columnas: Map<CampoLector, number>,
  fila: number,
): Promise<FilaLectorLeida> {
  const celda = (campo: CampoLector) => {
    const i = columnas.get(campo);
    return i === undefined ? undefined : celdas[i];
  };
  const texto = (campo: CampoLector) =>
    textoCelda(celda(campo)).replace(/\s+/g, ' ');
  const errores: Record<string, string[]> = {};
  const avisos: string[] = [];

  const dni = completarDni(texto('dni'));
  if (dni.completado) avisos.push(`DNI completado como ${dni.dni}`);
  const apoderado = completarDni(texto('apoderadoDni'));

  const categoriaTexto = texto('categoria');
  const categoria = categoriaDeTexto(categoriaTexto);
  if (categoriaTexto && !categoria) {
    errores.categoria = [
      `«${categoriaTexto}» no es una categoría válida: use Estudiante, Docente o Administrativo`,
    ];
  }
  const nacimientoTexto = texto('fechaNacimiento');
  const nacimiento = nacimientoTexto
    ? fechaDeNacimiento(celda('fechaNacimiento'))
    : null;
  if (nacimientoTexto && !nacimiento) {
    errores.fechaNacimiento = [
      'La fecha de nacimiento debe tener el formato DD/MM/AAAA',
    ];
  }

  const plano = {
    dni: dni.dni,
    apellidos: texto('apellidos'),
    nombres: texto('nombres'),
    categoria: categoria ?? (categoriaTexto ? undefined : ''),
    fechaNacimiento: nacimiento ?? (nacimientoTexto ? undefined : ''),
    codigo: texto('codigo').toUpperCase() || undefined,
    escuela: texto('escuela') || undefined,
    apoderadoDni: apoderado.dni || undefined,
    apoderadoNombre: texto('apoderadoNombre') || undefined,
    consentimientoApoderado: SI.has(
      normalizar(texto('consentimientoApoderado')),
    ),
  };
  const datos = plainToInstance(CrearLectorDto, plano);
  for (const e of await validate(datos)) {
    if (errores[e.property]) continue;
    const mensajes = Object.values(e.constraints ?? {});
    if (mensajes.length) errores[e.property] = [mensajes[mensajes.length - 1]];
  }
  return { fila, datos, errores, avisos };
}
