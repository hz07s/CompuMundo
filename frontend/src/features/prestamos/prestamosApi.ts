import { api } from '../../services/api'
import type {
  DevolucionRegistrada,
  EjemplarConsulta,
  FiltrosPrestamos,
  LectorVerificacion,
  NuevoPrestamo,
  PrestamoActivo,
  PrestamoRegistrado,
  PrestamosPaginados,
  RenovacionRegistrada,
} from './types'

export const prestamosApi = {
  /** HU-008: historial con filtros; solo se envían los filtros con valor. */
  async consultar({ estado, q, desde, hasta, page, limit }: FiltrosPrestamos) {
    const { data } = await api.get<PrestamosPaginados>('/prestamos', {
      params: {
        page,
        limit,
        ...(estado && { estado }),
        ...(q?.trim() && { q: q.trim() }),
        ...(desde && { desde }),
        ...(hasta && { hasta }),
      },
    })
    return data
  },

  /**
   * Verificación presencial: datos del lector con el DNI completo. Acepta el
   * DNI (8 dígitos; el backend también lo prueba como CUI) o el código
   * universitario (ADR-022). Va en el cuerpo, no en la URL.
   */
  async verificarLector(dniOCodigo: string) {
    const valor = dniOCodigo.trim()
    const { data } = await api.post<LectorVerificacion>(
      '/lectores/verificacion',
      /^\d{8}$/.test(valor) ? { dni: valor } : { codigo: valor },
    )
    return data
  },

  async consultarEjemplar(codigo: string) {
    const { data } = await api.get<EjemplarConsulta>(
      `/ejemplares/${encodeURIComponent(codigo)}`,
    )
    return data
  },

  async registrar(prestamo: NuevoPrestamo) {
    const { data } = await api.post<PrestamoRegistrado>('/prestamos', prestamo)
    return data
  },

  /** HU-005: préstamo activo (Vigente o Vencido) de un ejemplar, por su código. */
  async buscarActivo(codigoEjemplar: string) {
    const { data } = await api.get<PrestamoActivo>('/prestamos/activo', {
      params: { codigoEjemplar },
    })
    return data
  },

  /** Con `diferida`, devolución anotada en la planilla de contingencia (R-07). */
  async devolver(
    prestamoId: string,
    diferida?: { fechaDevuelto: string; motivoContingencia: string },
  ) {
    const { data } = await api.patch<DevolucionRegistrada>(
      `/prestamos/${prestamoId}/devolucion`,
      diferida,
    )
    return data
  },

  /** RN-10: extiende el plazo a hoy + 3 días hábiles. */
  async renovar(prestamoId: string) {
    const { data } = await api.patch<RenovacionRegistrada>(
      `/prestamos/${prestamoId}/renovacion`,
    )
    return data
  },

  /** Solo el Administrador (RN-02). */
  async desbloquearLector(lectorId: string, motivo: string) {
    await api.post(`/lectores/${lectorId}/desbloqueo`, { motivo })
  },
}
