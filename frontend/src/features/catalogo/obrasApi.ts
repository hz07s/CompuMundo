import { api } from '../../services/api'
import { obtenerArchivo } from '../../services/descargas'
import type {
  CambiosObra,
  NuevaObra,
  ObraDetalle,
  ObrasPaginadas,
  ResultadoImportacion,
  VistaPreviaImportacion,
} from './types'

export interface FiltrosObras {
  page: number
  limit: number
  q?: string
  categoria?: string
}

function formulario(archivo: File): FormData {
  const datos = new FormData()
  datos.append('archivo', archivo)
  return datos
}

export const obrasApi = {
  async crear(obra: NuevaObra) {
    const { data } = await api.post<ObraDetalle>('/obras', obra)
    return data
  },

  /** Listado con búsqueda (título, autor, categoría o código, sin tildes). */
  async listar({ page, limit, q, categoria }: FiltrosObras) {
    const { data } = await api.get<ObrasPaginadas>('/obras', {
      params: {
        page,
        limit,
        ...(q?.trim() && { q: q.trim() }),
        ...(categoria && { categoria }),
      },
    })
    return data
  },

  async detalle(id: string) {
    const { data } = await api.get<ObraDetalle>(`/obras/${id}`)
    return data
  },

  async categorias() {
    const { data } = await api.get<string[]>('/obras/categorias')
    return data
  },

  async actualizar(id: string, cambios: CambiosObra) {
    const { data } = await api.patch<ObraDetalle>(`/obras/${id}`, cambios)
    return data
  },

  async agregarEjemplares(id: string, cantidad: number) {
    const { data } = await api.post<ObraDetalle>(`/obras/${id}/ejemplares`, {
      cantidad,
    })
    return data
  },

  async darDeBajaEjemplar(obraId: string, ejemplarId: string) {
    const { data } = await api.patch<ObraDetalle>(
      `/obras/${obraId}/ejemplares/${ejemplarId}/baja`,
    )
    return data
  },

  /** Carga masiva: primero se valida sin guardar (ADR-021). */
  async vistaPrevia(archivo: File) {
    const { data } = await api.post<VistaPreviaImportacion>(
      '/catalogo/importacion/vista-previa',
      formulario(archivo),
    )
    return data
  },

  async importar(archivo: File) {
    const { data } = await api.post<ResultadoImportacion>(
      '/catalogo/importacion',
      formulario(archivo),
    )
    return data
  },

  plantilla: (formato: 'xlsx' | 'csv') =>
    obtenerArchivo(`/catalogo/importacion/plantilla.${formato}`),

  exportar: () => obtenerArchivo('/catalogo/exportacion.xlsx'),
}
