import axios from 'axios'
import { api } from './api'

function leerTexto(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text()
  return new Promise((resolve, reject) => {
    const lector = new FileReader()
    lector.onload = () => resolve(String(lector.result))
    lector.onerror = () => reject(lector.error)
    lector.readAsText(blob)
  })
}

/**
 * Descarga un archivo de la API como blob. Con responseType 'blob' el cuerpo
 * de un error también llega como Blob y normalizarError no podría leer el
 * mensaje del servidor (D-02): si es JSON, se reemplaza por el objeto antes
 * de relanzar el error.
 */
export async function obtenerArchivo(
  ruta: string,
  params?: Record<string, string | undefined>,
): Promise<Blob> {
  try {
    const { data } = await api.get<Blob>(ruta, {
      responseType: 'blob',
      // Solo se envían los filtros con valor.
      ...(params && {
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v)),
      }),
    })
    return data
  } catch (error) {
    const respuesta = axios.isAxiosError(error) ? error.response : undefined
    if (respuesta?.data instanceof Blob) {
      try {
        respuesta.data = JSON.parse(await leerTexto(respuesta.data))
      } catch {
        // Cuerpo no JSON: queda el mensaje genérico de normalizarError.
      }
    }
    throw error
  }
}

/** Fecha de hoy en Lima (AAAA-MM-DD), igual que los nombres que pone el backend. */
export function hoyLima(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' })
}

/** Ofrece el blob como descarga con el nombre indicado. */
export function guardarArchivo(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  // D-03: revocar después de que el navegador tome la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
