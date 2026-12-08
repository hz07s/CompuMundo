import { api } from '../../services/api'

/** Obra del catálogo público (ADR-023): sin códigos ni datos de lectores. */
export interface ObraPublica {
  id: string
  titulo: string
  autores: string[]
  categoria: string
  anioEdicion: number
  volumen: number | null
  ejemplares: number
  disponibles: number
  /** AAAA-MM-DD, solo si no hay ejemplares disponibles. */
  proximaDevolucion: string | null
}

export interface CatalogoPublico {
  data: ObraPublica[]
  total: number
  page: number
  limit: number
}

export interface ConsultaPublica {
  q?: string
  categoria?: string
  disponibles?: boolean
  page: number
  limit: number
}

export const catalogoPublicoApi = {
  async buscar({ q, categoria, disponibles, page, limit }: ConsultaPublica) {
    const { data } = await api.get<CatalogoPublico>('/publico/catalogo', {
      params: {
        page,
        limit,
        ...(q?.trim() && { q: q.trim() }),
        ...(categoria && { categoria }),
        ...(disponibles && { disponibles: true }),
      },
    })
    return data
  },

  async categorias() {
    const { data } = await api.get<string[]>('/publico/catalogo/categorias')
    return data
  },
}
