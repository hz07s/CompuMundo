import { useEffect, useState } from 'react'
import { getHealth } from '../services/healthService'

type ApiState = 'cargando' | 'iniciando' | 'conectada' | 'sin conexión'

/**
 * En el plan gratuito de Render la API se duerme tras 15 minutos sin uso y
 * despertar tarda alrededor de un minuto: se reintenta cada 5 s hasta 2 min
 * antes de declararla sin conexión.
 */
export const INTENTOS_API = 24
export const ESPERA_REINTENTO_MS = 5000

/** Indicador del estado de la API (GET /health). */
export default function EstadoApi() {
  const [apiState, setApiState] = useState<ApiState>('cargando')
  const [ronda, setRonda] = useState(0)

  useEffect(() => {
    let cancelado = false
    let temporizador: ReturnType<typeof setTimeout> | undefined

    async function probar(intento: number) {
      try {
        const health = await getHealth()
        if (cancelado) return
        if (health.status === 'ok') {
          setApiState('conectada')
          return
        }
      } catch {
        // Sin respuesta: el servidor puede estar despertando.
      }
      if (cancelado) return
      if (intento < INTENTOS_API) {
        setApiState('iniciando')
        temporizador = setTimeout(() => {
          void probar(intento + 1)
        }, ESPERA_REINTENTO_MS)
      } else {
        setApiState('sin conexión')
      }
    }

    void probar(1)
    return () => {
      cancelado = true
      clearTimeout(temporizador)
    }
  }, [ronda])

  function reintentar() {
    setApiState('cargando')
    setRonda((r) => r + 1)
  }

  return (
    <div className="estado-api" role="status">
      <p>
        API: <strong data-testid="api-state">{apiState}</strong>
      </p>
      {apiState === 'iniciando' && (
        <p>El servidor se está iniciando; puede tardar hasta un minuto.</p>
      )}
      {apiState === 'sin conexión' && (
        <button type="button" className="boton-texto" onClick={reintentar}>
          Reintentar
        </button>
      )}
    </div>
  )
}
