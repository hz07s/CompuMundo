import { useState, type FormEvent } from 'react'
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  type Location,
} from 'react-router-dom'
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google'
import EstadoApi from '../components/EstadoApi'
import { googleClientId } from '../config'
import { destinoTrasLogin, INICIO_POR_ROL, RUTAS } from '../features/auth/rutas'
import { useAuth } from '../features/auth/useAuth'
import { normalizarError } from '../services/apiError'

interface Errores {
  nombreUsuario?: string
  password?: string
  general?: string
}

export default function LoginPage() {
  const { sesion, login, loginConGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const desde = (location.state as { desde?: Location } | null)?.desde

  const [nombreUsuario, setNombreUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [errores, setErrores] = useState<Errores>({})
  const [enviando, setEnviando] = useState(false)

  if (sesion.estado === 'autenticado') {
    return <Navigate to={INICIO_POR_ROL[sesion.usuario.rol]} replace />
  }

  function validar(): Errores {
    const nuevos: Errores = {}
    if (!nombreUsuario.trim()) nuevos.nombreUsuario = 'Ingrese su usuario'
    if (!password) nuevos.password = 'Ingrese su contraseña'
    return nuevos
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const nuevos = validar()
    setErrores(nuevos)
    if (Object.keys(nuevos).length) return

    setEnviando(true)
    try {
      const usuario = await login(nombreUsuario.trim(), password)
      navigate(destinoTrasLogin(usuario.rol, desde?.pathname), {
        replace: true,
      })
    } catch (error) {
      const { mensaje, campos } = normalizarError(error)
      setErrores({ ...campos, general: mensaje })
      setPassword('')
    } finally {
      setEnviando(false)
    }
  }

  async function onGoogleSuccess(response: CredentialResponse) {
    if (!response.credential) {
      setErrores({ general: 'No se recibió la credencial de Google' })
      return
    }
    setEnviando(true)
    setErrores({})
    try {
      const usuario = await loginConGoogle(response.credential)
      navigate(destinoTrasLogin(usuario.rol, desde?.pathname), {
        replace: true,
      })
    } catch (error) {
      const { mensaje, campos } = normalizarError(error)
      setErrores({ ...campos, general: mensaje })
    } finally {
      setEnviando(false)
    }
  }

  function onGoogleError() {
    setErrores({ general: 'Error al comunicarse con Google' })
  }

  return (
    <main className="login">
      <form className="tarjeta" onSubmit={onSubmit} noValidate>
        <span className="marca" aria-hidden="true">
          <span className="marca-logo">CM</span>
          <span>
            CompuMundo<small>CEDIS</small>
          </span>
        </span>
        <h1>Iniciar sesión</h1>
        <p className="subtitulo">
          Sistema de biblioteca del CEDIS. Ingrese con su cuenta del personal.
        </p>

        {errores.general && (
          <p className="alerta" role="alert">
            {errores.general}
          </p>
        )}

        <label htmlFor="nombreUsuario">Usuario</label>
        <input
          id="nombreUsuario"
          autoComplete="username"
          value={nombreUsuario}
          onChange={(e) => setNombreUsuario(e.target.value)}
          aria-invalid={!!errores.nombreUsuario}
          aria-describedby="error-nombreUsuario"
          disabled={enviando}
          autoFocus
        />
        <span id="error-nombreUsuario" className="error-campo">
          {errores.nombreUsuario}
        </span>

        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={!!errores.password}
          aria-describedby="error-password"
          disabled={enviando}
        />
        <span id="error-password" className="error-campo">
          {errores.password}
        </span>

        <button type="submit" className="boton-primario" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>

        {googleClientId() && (
          <>
            <div className="separador-login" aria-hidden="true">
              <span>o</span>
            </div>
            <div className="google-login-contenedor">
              <GoogleLogin
                onSuccess={onGoogleSuccess}
                onError={onGoogleError}
                text="signin_with"
                shape="rectangular"
                width="296"
              />
            </div>
          </>
        )}

        <EstadoApi />

        <p className="ayuda enlace-publico">
          ¿Busca un libro? <Link to={RUTAS.consulta}>Consulte el catálogo</Link>{' '}
          sin iniciar sesión.
        </p>
      </form>
    </main>
  )
}
