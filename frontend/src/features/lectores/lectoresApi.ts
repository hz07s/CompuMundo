import { api } from '../../services/api'
import type {
  CambiosLector,
  FiltrosLectores,
  LectoresPaginados,
  LectorRegistrado,
  NuevoLector,
} from './types'

export const lectoresApi = {
  async crear(lector: NuevoLector) {
    const { data } = await api.post<LectorRegistrado>('/lectores', lector)
    return data
  },

  /** HU-009: listado con búsqueda y filtro por categoría. */
  async listar({ q, categoria, page, limit }: FiltrosLectores) {
    const { data } = await api.get<LectoresPaginados>('/lectores', {
      params: {
        page,
        limit,
        ...(q?.trim() && { q: q.trim() }),
        ...(categoria && { categoria }),
      },
    })
    return data
  },

  /** HU-011: edición con auditoría. */
  async actualizar(id: string, cambios: CambiosLector) {
    const { data } = await api.patch<LectorRegistrado>(
      `/lectores/${id}`,
      cambios,
    )
    return data
  },
}
