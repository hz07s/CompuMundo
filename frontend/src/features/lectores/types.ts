export const CATEGORIAS_LECTOR = [
  'ESTUDIANTE',
  'DOCENTE',
  'ADMINISTRATIVO',
] as const

export type CategoriaLector = (typeof CATEGORIAS_LECTOR)[number]

export const NOMBRE_CATEGORIA: Record<CategoriaLector, string> = {
  ESTUDIANTE: 'Estudiante',
  DOCENTE: 'Docente',
  ADMINISTRATIVO: 'Administrativo',
}

/** Cuerpo de POST /lectores. */
export interface NuevoLector {
  dni: string
  nombres: string
  apellidos: string
  categoria: CategoriaLector
  fechaNacimiento: string
  codigo?: string
  escuela?: string
  apoderadoDni?: string
  apoderadoNombre?: string
  consentimientoApoderado?: boolean
}

/** Respuesta del alta: el DNI llega siempre enmascarado (RNF-02). */
export interface LectorRegistrado {
  id: string
  dni: string
  nombres: string
  apellidos: string
  categoria: CategoriaLector
  fechaNacimiento: string
  /** Código universitario (CUI) o institucional (ADR-022). */
  codigo: string | null
  escuela: string | null
  esMenor: boolean
  apoderadoNombre: string | null
  apoderadoDni: string | null
  consentimientoApoderado: boolean
  activo: boolean
  creadoEn: string
  /** Última modificación y su responsable (RF-16). */
  actualizadoEn: string
  actualizadoPor: string | null
}

/** Cuerpo de PATCH /lectores/:id (HU-011): solo los campos que cambian. */
export type CambiosLector = Partial<NuevoLector>

/** Respuesta de GET /lectores (HU-009). */
export interface LectoresPaginados {
  data: LectorRegistrado[]
  total: number
  page: number
  limit: number
}

export interface FiltrosLectores {
  q?: string
  categoria?: CategoriaLector | ''
  page: number
  limit: number
}

export type AccionImportacionLector = 'NUEVO' | 'EXISTENTE' | 'ERROR'

export interface FilaImportacionLector {
  fila: number
  accion: AccionImportacionLector
  /** DNI enmascarado (RNF-02). */
  dni: string
  apellidos: string
  nombres: string
  categoria: CategoriaLector | null
  codigo: string | null
  escuela: string | null
  esMenor: boolean
  errores: string[]
  avisos: string[]
}

export interface ResumenImportacionLectores {
  filas: number
  nuevos: number
  existentes: number
  filasConError: number
}

export interface VistaPreviaLectores {
  resumen: ResumenImportacionLectores
  filas: FilaImportacionLector[]
}

export interface ResultadoImportacionLectores {
  resumen: ResumenImportacionLectores
  registrados: number
}
