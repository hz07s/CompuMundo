import { useEffect, useRef, useState, type FormEvent } from 'react'
import { normalizarError } from '../../services/apiError'
import {
  errorDiferido,
  esDiferido,
  SIN_DIFERIR,
  type RegistroDiferido,
} from './contingencia'
import { prestamosApi } from './prestamosApi'
import RegistroDiferidoCampos from './RegistroDiferidoCampos'
import {
  formatearFecha,
  type DevolucionRegistrada,
  type PrestamoActivo,
  type RenovacionRegistrada,
} from './types'

/**
 * Devolución de un ejemplar (HU-005): el código se escanea o se escribe, se
 * muestra el préstamo y se confirma. Al terminar, el campo vuelve a quedar en
 * foco para el siguiente ejemplar. El DNI llega enmascarado (RNF-02).
 * Desde aquí también se renueva el préstamo (RN-10) si el lector trae el
 * libro para extender el plazo, y se registran devoluciones anotadas en la
 * planilla de contingencia (R-07).
 */
export default function DevolucionEjemplar() {
  const [codigo, setCodigo] = useState('')
  const [prestamo, setPrestamo] = useState<PrestamoActivo | null>(null)
  const [devuelto, setDevuelto] = useState<DevolucionRegistrada | null>(null)
  const [renovado, setRenovado] = useState<RenovacionRegistrada | null>(null)
  const [diferido, setDiferido] = useState<RegistroDiferido>(SIN_DIFERIR)
  const [erroresDiferido, setErroresDiferido] =
    useState<ReturnType<typeof errorDiferido>>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const campoCodigo = useRef<HTMLInputElement>(null)

  // El campo está deshabilitado mientras se confirma: se enfoca al terminar.
  useEffect(() => {
    if (devuelto || renovado) campoCodigo.current?.focus()
  }, [devuelto, renovado])

  async function buscar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPrestamo(null)
    setDevuelto(null)
    setRenovado(null)
    if (!codigo.trim()) {
      setError('El código del ejemplar es obligatorio')
      return
    }
    setCargando(true)
    try {
      setPrestamo(await prestamosApi.buscarActivo(codigo.trim()))
    } catch (err) {
      setError(normalizarError(err).mensaje)
    } finally {
      setCargando(false)
    }
  }

  async function confirmar() {
    if (!prestamo) return
    setError(null)
    const errores = errorDiferido(diferido)
    setErroresDiferido(errores)
    if (errores) return
    setCargando(true)
    try {
      setDevuelto(
        esDiferido(diferido)
          ? await prestamosApi.devolver(prestamo.id, {
              fechaDevuelto: diferido.fecha,
              motivoContingencia: diferido.motivo.trim(),
            })
          : await prestamosApi.devolver(prestamo.id),
      )
      setPrestamo(null)
      setDiferido(SIN_DIFERIR)
      setCodigo('')
    } catch (err) {
      setError(normalizarError(err).mensaje)
    } finally {
      setCargando(false)
    }
  }

  async function renovar() {
    if (!prestamo) return
    setError(null)
    setCargando(true)
    try {
      setRenovado(await prestamosApi.renovar(prestamo.id))
      setPrestamo(null)
      setCodigo('')
    } catch (err) {
      setError(normalizarError(err).mensaje)
    } finally {
      setCargando(false)
    }
  }

  return (
    <section className="formulario" aria-label="Devolución de ejemplar">
      <h2>Ejemplar entregado</h2>
      <label htmlFor="codigo-devolucion">Código del ejemplar</label>
      <form onSubmit={buscar} noValidate className="fila-autor">
        <input
          ref={campoCodigo}
          id="codigo-devolucion"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="CEDIS-2026-000001"
          maxLength={20}
          autoComplete="off"
          autoFocus
          disabled={cargando}
        />
        <button type="submit" className="boton-secundario" disabled={cargando}>
          Buscar préstamo
        </button>
      </form>

      {error && (
        <p className="alerta" role="alert">
          {error}
        </p>
      )}

      {prestamo && (
        <div className="datos-lector" aria-label="Datos del préstamo">
          <p>
            <strong>{prestamo.ejemplar.titulo}</strong> ·{' '}
            <code>{prestamo.ejemplar.codigo}</code>
          </p>
          <p>
            Lector: {prestamo.lector.nombres} {prestamo.lector.apellidos} · DNI{' '}
            <code>{prestamo.lector.dni}</code>
          </p>
          <p>
            Préstamo: {formatearFecha(prestamo.fechaPrestamo)} · Devolución
            pactada: {formatearFecha(prestamo.fechaDevolucion)}
          </p>
          {prestamo.estado === 'VENCIDO' && (
            <p role="status">
              <span className="estado critico">Vencido</span>{' '}
              <span className="ayuda">
                La devolución quedará registrada con atraso. Un préstamo vencido
                no se renueva.
              </span>
            </p>
          )}
          {prestamo.renovaciones > 0 && (
            <p className="ayuda">Este préstamo ya fue renovado.</p>
          )}
          <RegistroDiferidoCampos
            id="devolucion-diferida"
            operacion="devolución"
            valor={diferido}
            errores={erroresDiferido}
            disabled={cargando}
            onChange={(v) => {
              setDiferido(v)
              setErroresDiferido(null)
            }}
          />
          <div className="barra-acciones izquierda">
            <button
              type="button"
              className="boton-primario"
              onClick={confirmar}
              disabled={cargando}
            >
              Confirmar devolución
            </button>
            {prestamo.renovable && !esDiferido(diferido) && (
              <button
                type="button"
                className="boton-secundario"
                onClick={renovar}
                disabled={cargando}
              >
                Renovar 3 días hábiles más
              </button>
            )}
          </div>
        </div>
      )}

      {renovado && (
        <p className="resultado" role="status">
          Préstamo renovado: {renovado.ejemplar.titulo} (
          {renovado.ejemplar.codigo}). Nueva fecha de devolución:{' '}
          <strong>{formatearFecha(renovado.fechaDevolucion)}</strong> (antes{' '}
          {formatearFecha(renovado.fechaDevolucionAnterior)}).
        </p>
      )}

      {devuelto && (
        <p className="resultado" role="status">
          Devolución registrada: {devuelto.ejemplar.titulo} (
          {devuelto.ejemplar.codigo}) el{' '}
          {formatearFecha(devuelto.fechaDevuelto)}
          {devuelto.conAtraso ? ', con atraso.' : '.'}
        </p>
      )}
    </section>
  )
}
