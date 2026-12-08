import { useState } from 'react'
import { normalizarError } from '../../services/apiError'
import {
  guardarArchivo,
  hoyLima,
  obtenerArchivo,
} from '../../services/descargas'

/**
 * Respaldos (ADR-021). El Administrador descarga una copia legible de todos
 * los datos; la copia que sirve para restaurar se hace sola cada noche.
 */
export default function RespaldosPage() {
  const [descargando, setDescargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)

  async function descargar() {
    setError(null)
    setListo(false)
    setDescargando(true)
    try {
      guardarArchivo(
        await obtenerArchivo('/respaldos/completo.xlsx'),
        `respaldo-cedis-${hoyLima()}.xlsx`,
      )
      setListo(true)
    } catch (e) {
      setError(normalizarError(e).mensaje)
    } finally {
      setDescargando(false)
    }
  }

  return (
    <main className="page">
      <h1>Respaldos</h1>
      <p className="subtitulo">Copias de seguridad de los datos del CEDIS.</p>

      <div className="tarjetas-respaldo">
        <section className="formulario" aria-labelledby="titulo-automatico">
          <h2 id="titulo-automatico">Respaldo automático</h2>
          <p>
            Todas las noches, a las 00:30, se guarda una copia completa y
            cifrada de la base de datos durante 30 días. Es la que se usa para{' '}
            <strong>restaurar</strong> el sistema si algo sale mal.
          </p>
          <p className="ayuda">
            No requiere ninguna acción. El procedimiento de restauración está en
            la documentación técnica (docs/respaldos.md).
          </p>
        </section>

        <section className="formulario" aria-labelledby="titulo-excel">
          <h2 id="titulo-excel">Respaldo en Excel</h2>
          <p>
            Descargue todos los datos en un libro de Excel: catálogo,
            ejemplares, lectores, préstamos, desbloqueos y cuentas del personal
            (sin contraseñas). Sirve para archivo, auditoría o para pasar los
            datos a otro sistema.
          </p>
          <p className="aviso">
            Contiene datos personales, incluido el DNI completo de lectores y
            apoderados (Ley 29733). Guárdelo en una carpeta con acceso
            restringido y no lo envíe por correo ni mensajería.
          </p>
          {error && (
            <p className="alerta" role="alert">
              {error}
            </p>
          )}
          {listo && (
            <p className="exito" role="status">
              Respaldo descargado. Revise la carpeta de descargas.
            </p>
          )}
          <button
            type="button"
            className="boton-primario"
            onClick={() => void descargar()}
            disabled={descargando}
          >
            {descargando
              ? 'Preparando el respaldo…'
              : 'Descargar respaldo completo'}
          </button>
        </section>
      </div>
    </main>
  )
}
