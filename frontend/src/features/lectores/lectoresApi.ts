import { api } from '../../services/api'
import { obtenerArchivo } from '../../services/descargas'
import type {
  ResultadoImportacionLectores,
  VistaPreviaLectores,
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

  /** Escuelas en uso, para sugerirlas en el formulario. */
  async escuelas() {
    const { data } = await api.get<string[]>('/lectores/escuelas')
    return data
  },

  /** ADR-022: valida la nómina sin guardar nada. */
  async vistaPrevia(archivo: File) {
    const { data } = await api.post<VistaPreviaLectores>(
      '/lectores/importacion/vista-previa',
      formulario(archivo),
    )
    return data
  },

  async importar(archivo: File) {
    const { data } = await api.post<ResultadoImportacionLectores>(
      '/lectores/importacion',
      formulario(archivo),
    )
    return data
  },

  plantilla(formato: 'xlsx' | 'csv') {
    return obtenerArchivo(`/lectores/importacion/plantilla.${formato}`)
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

function formulario(archivo: File) {
  const datos = new FormData()
  datos.append('archivo', archivo)
  return datos
}
