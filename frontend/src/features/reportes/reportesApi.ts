import { api } from '../../services/api'
import { obtenerArchivo } from '../../services/descargas'
import type { Indicadores, PeriodoIndicadores, ReporteMorosidad } from './types'

export const reportesApi = {
  async morosidad() {
    const { data } = await api.get<ReporteMorosidad>('/reportes/morosidad')
    return data
  },

  /** HU-006 #3: descarga el .pdf como blob. */
  morosidadPdf: () => obtenerArchivo('/reportes/morosidad.pdf'),

  /** HU-006 #2: descarga el .xlsx como blob. */
  morosidadExcel: () => obtenerArchivo('/reportes/morosidad.xlsx'),

  /** ADR-022: tablero de indicadores del periodo. */
  async indicadores({ desde, hasta }: PeriodoIndicadores = {}) {
    const { data } = await api.get<Indicadores>('/reportes/indicadores', {
      params: { ...(desde && { desde }), ...(hasta && { hasta }) },
    })
    return data
  },

  indicadoresExcel: ({ desde, hasta }: PeriodoIndicadores = {}) =>
    obtenerArchivo('/reportes/indicadores.xlsx', { desde, hasta }),
}
