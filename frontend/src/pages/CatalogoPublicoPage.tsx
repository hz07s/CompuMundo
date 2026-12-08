import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { RUTAS } from '../features/auth/rutas'
import { formatearFecha } from '../features/prestamos/types'
import {
  catalogoPublicoApi,
  type CatalogoPublico,
  type ObraPublica,
} from '../features/publico/catalogoPublicoApi'
import { normalizarError } from '../services/apiError'

const POR_PAGINA = 20

function Disponibilidad({ obra }: { obra: ObraPublica }) {
  if (obra.disponibles > 0) {
    return (
      <p className="disponibilidad">
        <span className="estado ok">Disponible</span>{' '}
        <span className="ayuda">
          {obra.disponibles} de {obra.ejemplares}{' '}
          {obra.ejemplares === 1 ? 'ejemplar' : 'ejemplares'}
        </span>
      </p>
    )
  }
  return (
    <p className="disponibilidad">
      <span className="estado advertencia">Prestado</span>{' '}
      <span className="ayuda">
        {obra.proximaDevolucion
          ? `Se espera que vuelva el ${formatearFecha(obra.proximaDevolucion)}`
          : obra.ejemplares === 1
            ? 'Su único ejemplar está prestado'
            : `Sus ${obra.ejemplares} ejemplares están prestados`}
      </span>
    </p>
  )
}

/**
 * ADR-023 · Catálogo público: cualquier estudiante busca un libro y ve si
 * está disponible antes de ir a la biblioteca. Sin sesión. La búsqueda queda
 * en la dirección (?q=…) para poder compartirla.
 */
export default function CatalogoPublicoPage() {
  const [parametros, setParametros] = useSearchParams()
  const q = parametros.get('q') ?? ''
  const categoria = parametros.get('categoria') ?? ''
  const soloDisponibles = parametros.get('disponibles') === '1'
  const pagina = Math.max(1, Number(parametros.get('pagina')) || 1)

  const [texto, setTexto] = useState(q)
  const [categorias, setCategorias] = useState<string[]>([])
  const [resultado, setResultado] = useState<CatalogoPublico | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)

  const cambiar = (cambios: Record<string, string | null>) =>
    setParametros(
      (actual) => {
        const nuevos = new URLSearchParams(actual)
        for (const [clave, valor] of Object.entries(cambios)) {
          if (valor) nuevos.set(clave, valor)
          else nuevos.delete(clave)
        }
        // Un filtro nuevo vuelve a la primera página.
        if (!('pagina' in cambios)) nuevos.delete('pagina')
        return nuevos
      },
      { replace: true },
    )

  useEffect(() => {
    catalogoPublicoApi
      .categorias()
      .then(setCategorias)
      .catch(() => setCategorias([]))
  }, [])

  // Busca mientras se escribe, con una pausa para no consultar en cada tecla.
  useEffect(() => {
    if (texto.trim() === q) return
    const espera = setTimeout(() => cambiar({ q: texto.trim() || null }), 350)
    return () => clearTimeout(espera)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto])

  useEffect(() => {
    let vigente = true
    setCargando(true)
    setError(null)
    catalogoPublicoApi
      .buscar({
        q,
        categoria,
        disponibles: soloDisponibles,
        page: pagina,
        limit: POR_PAGINA,
      })
      .then((r) => vigente && setResultado(r))
      .catch((e: unknown) => vigente && setError(normalizarError(e).mensaje))
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [q, categoria, soloDisponibles, pagina])

  const totalPaginas = resultado
    ? Math.max(1, Math.ceil(resultado.total / POR_PAGINA))
    : 1
  const filtrando = !!(q || categoria || soloDisponibles)

  return (
    <div className="publico">
      <header className="publico-encabezado">
        <span className="marca">
          <span className="marca-logo" aria-hidden="true">
            CM
          </span>
          <span>
            CompuMundo<small>Biblioteca</small>
          </span>
        </span>
        <Link to={RUTAS.login} className="boton-texto">
          Acceso del personal
        </Link>
      </header>

      <main className="page publico-contenido">
        <h1>Catálogo de la biblioteca</h1>
        <p className="subtitulo">
          Busque un libro y vea si está disponible. Para llevarlo, acérquese a
          la biblioteca con su DNI o carné universitario.
        </p>

        <form
          className="filtros"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            cambiar({ q: texto.trim() || null })
          }}
        >
          <div>
            <label htmlFor="buscar-publico">Buscar</label>
            <input
              id="buscar-publico"
              type="search"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Título, autor o tema"
              maxLength={100}
              autoFocus
            />
          </div>
          <div>
            <label htmlFor="categoria-publico">Categoría</label>
            <select
              id="categoria-publico"
              value={categoria}
              onChange={(e) => cambiar({ categoria: e.target.value || null })}
            >
              <option value="">Todas</option>
              {categorias.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <label className="casilla">
            <input
              type="checkbox"
              checked={soloDisponibles}
              onChange={(e) =>
                cambiar({ disponibles: e.target.checked ? '1' : null })
              }
            />
            Solo disponibles ahora
          </label>
        </form>

        {error && (
          <p className="alerta" role="alert">
            {error}
          </p>
        )}
        {!resultado && !error && <p role="status">Cargando el catálogo…</p>}

        {resultado && (
          <section aria-busy={cargando} aria-label="Resultados">
            <p className="ayuda" role="status">
              {resultado.total === 0
                ? filtrando
                  ? 'Ningún libro coincide con la búsqueda. Pruebe con otra palabra o quite los filtros.'
                  : 'Todavía no hay libros en el catálogo.'
                : `${resultado.total} ${resultado.total === 1 ? 'libro' : 'libros'}${filtrando ? ' encontrados' : ''}`}
            </p>
            <ul className="resultados-publicos">
              {resultado.data.map((o) => (
                <li key={o.id} className="obra-publica">
                  <h2>
                    {o.titulo}
                    {o.volumen !== null && ` · Vol. ${o.volumen}`}
                  </h2>
                  <p className="ayuda">
                    {o.autores.join('; ')} · {o.anioEdicion} · {o.categoria}
                  </p>
                  <Disponibilidad obra={o} />
                </li>
              ))}
            </ul>
            {resultado.total > POR_PAGINA && (
              <nav className="paginacion" aria-label="Paginación">
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => cambiar({ pagina: String(pagina - 1) })}
                  disabled={pagina <= 1 || cargando}
                >
                  Anterior
                </button>
                <span>
                  Página {pagina} de {totalPaginas}
                </span>
                <button
                  type="button"
                  className="boton-secundario"
                  onClick={() => cambiar({ pagina: String(pagina + 1) })}
                  disabled={pagina >= totalPaginas || cargando}
                >
                  Siguiente
                </button>
              </nav>
            )}
          </section>
        )}
      </main>
    </div>
  )
}
