import { useState } from 'react'
import { useAuth } from '../features/auth/useAuth'
import {
  errorDiferido,
  esDiferido,
  imprimirPlanilla,
  SIN_DIFERIR,
  type RegistroDiferido,
} from '../features/prestamos/contingencia'
import PrestamoConfirmado from '../features/prestamos/PrestamoConfirmado'
import RegistroDiferidoCampos from '../features/prestamos/RegistroDiferidoCampos'
import { prestamosApi } from '../features/prestamos/prestamosApi'
import SeleccionEjemplar from '../features/prestamos/SeleccionEjemplar'
import type {
  EjemplarConsulta,
  LectorVerificacion,
  PrestamoRegistrado,
} from '../features/prestamos/types'
import VerificacionLector from '../features/prestamos/VerificacionLector'
import { normalizarError } from '../services/apiError'

/**
 * Registro de préstamos con verificación presencial del DNI (HU-004, HU-007).
 * El Administrador consulta y desbloquea; solo el Bibliotecario registra.
 */
export default function PrestamosPage() {
  const { sesion } = useAuth()
  const rol = sesion.estado === 'autenticado' ? sesion.usuario.rol : null

  const [lector, setLector] = useState<LectorVerificacion | null>(null)
  const [ejemplar, setEjemplar] = useState<EjemplarConsulta | null>(null)
  const [justificacion, setJustificacion] = useState('')
  const [errorJustificacion, setErrorJustificacion] = useState<string>()
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [registrando, setRegistrando] = useState(false)
  const [registrado, setRegistrado] = useState<PrestamoRegistrado | null>(null)
  const [diferido, setDiferido] = useState<RegistroDiferido>(SIN_DIFERIR)
  const [erroresDiferido, setErroresDiferido] =
    useState<ReturnType<typeof errorDiferido>>(null)
  // Cambiar la clave reinicia los pasos 1 y 2 y borra el DNI completo de la pantalla.
  const [ronda, setRonda] = useState(0)

  if (!rol) return null

  const exigeJustificacion = lector?.morosidad.estado === 'ADVERTENCIA'
  const lectorApto =
    !!lector &&
    !lector.tienePrestamoActivo &&
    lector.morosidad.estado !== 'BLOQUEADO'
  const puedeRegistrar =
    rol === 'BIBLIOTECARIO' && lectorApto && !!ejemplar?.disponible
  // Explica por qué el botón está deshabilitado (no deja al usuario adivinando).
  const falta = !lector
    ? 'Verifique primero al lector.'
    : !lectorApto
      ? 'El lector no puede recibir un préstamo ahora.'
      : !ejemplar
        ? 'Consulte el ejemplar que se va a prestar.'
        : !ejemplar.disponible
          ? 'El ejemplar no está disponible.'
          : null

  async function registrar() {
    if (!lector || !ejemplar) return
    setErrorGeneral(null)
    if (exigeJustificacion && !justificacion.trim()) {
      setErrorJustificacion('La justificación escrita es obligatoria')
      return
    }
    setErrorJustificacion(undefined)
    const errores = errorDiferido(diferido)
    setErroresDiferido(errores)
    if (errores) return

    setRegistrando(true)
    try {
      const prestamo = await prestamosApi.registrar({
        lectorId: lector.id,
        codigoEjemplar: ejemplar.codigo,
        ...(exigeJustificacion && { justificacion: justificacion.trim() }),
        ...(esDiferido(diferido) && {
          fechaPrestamo: diferido.fecha,
          motivoContingencia: diferido.motivo.trim(),
        }),
      })
      setRegistrado(prestamo)
      setLector(null)
      setEjemplar(null)
      setJustificacion('')
      setDiferido(SIN_DIFERIR)
      setRonda((r) => r + 1)
    } catch (e) {
      setErrorGeneral(normalizarError(e).mensaje)
    } finally {
      setRegistrando(false)
    }
  }

  return (
    <main className="page">
      <h1>Préstamos</h1>
      <p className="subtitulo">
        Verifique al lector con su DNI o carné universitario, elija el ejemplar
        y registre el préstamo. La devolución se fija a 3 días hábiles.
      </p>
      {rol === 'ADMINISTRADOR' && (
        <p className="aviso">
          Como Administrador puede consultar al lector y desbloquearlo; solo el
          Bibliotecario registra préstamos.
        </p>
      )}

      <div className="catalogo">
        <VerificacionLector
          key={`lector-${ronda}`}
          rol={rol}
          lector={lector}
          justificacion={justificacion}
          errorJustificacion={errorJustificacion}
          onVerificado={(l) => {
            setLector(l)
            setRegistrado(null)
            setErrorGeneral(null)
          }}
          onJustificacion={(t) => {
            setJustificacion(t)
            setErrorJustificacion(undefined)
          }}
        />
        <SeleccionEjemplar
          key={`ejemplar-${ronda}`}
          ejemplar={ejemplar}
          onConsultado={(e) => {
            setEjemplar(e)
            setErrorGeneral(null)
          }}
        />
      </div>

      {errorGeneral && (
        <p className="alerta" role="alert">
          {errorGeneral}
        </p>
      )}

      {rol === 'BIBLIOTECARIO' && (
        <RegistroDiferidoCampos
          id="prestamo-diferido"
          operacion="préstamo"
          valor={diferido}
          errores={erroresDiferido}
          disabled={registrando}
          onChange={(v) => {
            setDiferido(v)
            setErroresDiferido(null)
          }}
        />
      )}

      {rol === 'BIBLIOTECARIO' && (
        <div className="barra">
          <button
            type="button"
            className="boton-primario"
            onClick={registrar}
            disabled={!puedeRegistrar || registrando}
            aria-describedby={falta ? 'falta-prestamo' : undefined}
          >
            {registrando ? 'Registrando…' : 'Registrar préstamo'}
          </button>
          {falta && (
            <span id="falta-prestamo" className="ayuda">
              {falta}
            </span>
          )}
        </div>
      )}

      {registrado && <PrestamoConfirmado prestamo={registrado} />}

      <p className="ayuda contingencia">
        ¿Sin internet?{' '}
        <button
          type="button"
          className="boton-texto"
          onClick={() => {
            if (!imprimirPlanilla()) {
              setErrorGeneral(
                'El navegador bloqueó la ventana de impresión. Permita ventanas emergentes para este sitio.',
              )
            }
          }}
        >
          Imprima la planilla de contingencia
        </button>{' '}
        y anote ahí los préstamos; luego regístrelos con su fecha real.
      </p>
    </main>
  )
}
