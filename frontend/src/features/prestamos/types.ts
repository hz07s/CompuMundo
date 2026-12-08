import type { CategoriaLector } from '../lectores/types'

export type EstadoMorosidad = 'LIBRE' | 'ADVERTENCIA' | 'BLOQUEADO'

/** Lector en la verificación presencial: único contexto con el DNI completo (RNF-02). */
export interface LectorVerificacion {
  id: string
  dni: string
  /** Código universitario y escuela (ADR-022). */
  codigo: string | null
  escuela: string | null
  nombres: string
  apellidos: string
  categoria: CategoriaLector
  esMenor: boolean
  apoderadoNombre: string | null
  apoderadoDni: string | null
  activo: boolean
  /** Tiene un préstamo Vigente o Vencido (RN-08). */
  tienePrestamoActivo: boolean
  morosidad: {
    estado: EstadoMorosidad
    devolucionesTardias: number
    mensaje: string | null
  }
}

export interface EjemplarConsulta {
  id: string
  codigo: string
  estado: 'DISPONIBLE' | 'PRESTADO'
  disponible: boolean
  obra: { id: string; titulo: string }
}

/** Cuerpo de POST /prestamos. */
export interface NuevoPrestamo {
  lectorId: string
  codigoEjemplar: string
  justificacion?: string
  /** R-07: préstamo anotado en la planilla de contingencia. */
  fechaPrestamo?: string
  motivoContingencia?: string
}

export interface PrestamoRegistrado {
  id: string
  estado: 'VIGENTE' | 'VENCIDO' | 'DEVUELTO'
  /** AAAA-MM-DD */
  fechaPrestamo: string
  /** AAAA-MM-DD: fecha del préstamo + 3 días hábiles (RN-01). */
  fechaDevolucion: string
  justificacion: string | null
  ejemplar: { codigo: string; titulo: string }
  /** El DNI llega enmascarado. */
  lector: { nombres: string; apellidos: string; dni: string }
}

/** AAAA-MM-DD → DD/MM/AAAA, sin pasar por zonas horarias. */
export function formatearFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-')
  return `${dia}/${mes}/${anio}`
}

/** Respuesta de GET /prestamos/activo (HU-005). El DNI llega enmascarado. */
export interface PrestamoActivo {
  id: string
  estado: 'VIGENTE' | 'VENCIDO'
  fechaPrestamo: string
  fechaDevolucion: string
  ejemplar: { codigo: string; titulo: string }
  lector: { nombres: string; apellidos: string; dni: string }
  /** RN-10: renovaciones hechas y si se puede renovar ahora. */
  renovaciones: number
  renovable: boolean
}

/** Respuesta de PATCH /prestamos/:id/renovacion (RN-10). */
export interface RenovacionRegistrada {
  id: string
  fechaDevolucionAnterior: string
  fechaDevolucion: string
  renovaciones: number
  ejemplar: { codigo: string; titulo: string }
}

/** Respuesta de PATCH /prestamos/:id/devolucion. */
export interface DevolucionRegistrada {
  id: string
  estado: 'DEVUELTO'
  fechaDevuelto: string
  conAtraso: boolean
  ejemplar: { codigo: string; titulo: string }
}

export type EstadoPrestamo = 'VIGENTE' | 'VENCIDO' | 'DEVUELTO'

export const NOMBRE_ESTADO_PRESTAMO: Record<EstadoPrestamo, string> = {
  VIGENTE: 'Vigente',
  VENCIDO: 'Vencido',
  DEVUELTO: 'Devuelto',
}

/** Fila de GET /prestamos (HU-008). El DNI llega enmascarado. */
export interface PrestamoListado {
  id: string
  estado: EstadoPrestamo
  fechaPrestamo: string
  fechaDevolucion: string
  fechaDevuelto: string | null
  diasAtraso: number
  justificacion: string | null
  ejemplar: { codigo: string; titulo: string }
  lector: { nombres: string; apellidos: string; dni: string }
  registradoPor: string | null
}

export interface PrestamosPaginados {
  data: PrestamoListado[]
  total: number
  page: number
  limit: number
}

export interface FiltrosPrestamos {
  estado?: EstadoPrestamo | ''
  q?: string
  desde?: string
  hasta?: string
  page: number
  limit: number
}
