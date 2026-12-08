export type EstadoEjemplar = 'DISPONIBLE' | 'PRESTADO'

export interface Ejemplar {
  id: string
  codigo: string
  estado: EstadoEjemplar
}

export interface ObraResumen {
  id: string
  titulo: string
  categoria: string
  autores: string[]
  fechaPublicacion: string
  volumen: number | null
  anioEdicion: number
  totalEjemplares: number
  disponibilidad: number
  creadoEn: string
}

export interface ObraDetalle extends ObraResumen {
  ejemplares: Ejemplar[]
}

export interface ObrasPaginadas {
  data: ObraResumen[]
  total: number
  page: number
  limit: number
}

/** Cuerpo de POST /obras. */
export interface NuevaObra {
  titulo: string
  categoria: string
  autores: string[]
  fechaPublicacion: string
  volumen?: number
  anioEdicion: number
  cantidad: number
}

/** Cuerpo de PATCH /obras/:id: solo los campos que cambian. */
export type CambiosObra = Partial<Omit<NuevaObra, 'cantidad' | 'volumen'>> & {
  volumen?: number | null
}

export type AccionImportacion = 'NUEVA' | 'EXISTENTE' | 'REPETIDA' | 'ERROR'

export interface FilaImportacion {
  fila: number
  accion: AccionImportacion
  titulo: string
  autores: string[]
  categoria: string
  fechaPublicacion: string
  anioEdicion: number | null
  volumen: number | null
  cantidad: number
  filaOriginal?: number
  errores: string[]
  avisos: string[]
}

export interface ResumenImportacion {
  filas: number
  filasValidas: number
  filasConError: number
  obrasNuevas: number
  obrasExistentes: number
  ejemplares: number
}

export interface VistaPreviaImportacion {
  resumen: ResumenImportacion
  filas: FilaImportacion[]
}

export interface ObraImportada {
  obraId: string
  titulo: string
  volumen: number | null
  existente: boolean
  codigos: string[]
}

export interface ResultadoImportacion {
  resumen: ResumenImportacion
  obras: ObraImportada[]
}
