import { Fragment, useEffect, useState } from 'react'
import { normalizarError } from '../../services/apiError'
import { formatearFecha } from '../prestamos/types'
import DetalleObra from './DetalleObra'
import { obrasApi } from './obrasApi'
import type { ObrasPaginadas } from './types'

const POR_PAGINA = 10
const ESPERA_BUSQUEDA_MS = 300

interface Props {
  /** Cambia cuando se registran o importan obras: recarga el listado. */
  version: number
  categorias: string[]
  /** Cambió una obra o sus ejemplares (p. ej., nuevas categorías). */
  onCambio: () => void
}

/**
 * Obras registradas, más recientes primero, con búsqueda por título, autor,
 * categoría o código de ejemplar (sin distinguir tildes). Cada fila se abre
 * para ver y gestionar sus ejemplares.
 */
export default function ListadoObras({ version, categorias, onCambio }: Props) {
  const [pagina, setPagina] = useState(1)
  const [texto, setTexto] = useState('')
  const [q, setQ] = useState('')
  const [categoria, setCategoria] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ObrasPaginadas | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  // Recarga la página actual tras cambiar una obra, sin volver a la primera.
  const [refresco, setRefresco] = useState(0)

  // Busca mientras se escribe, sin una consulta por tecla.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(texto.trim())
      setPagina(1)
    }, ESPERA_BUSQUEDA_MS)
    return () => clearTimeout(t)
  }, [texto])

  // Tras registrar o importar se vuelve a la primera página para verlo.
  useEffect(() => setPagina(1), [version])

  useEffect(() => {
    let vigente = true
    setError(null)
    setCargando(true)
    obrasApi
      .listar({ page: pagina, limit: POR_PAGINA, q, categoria })
      .then((r) => vigente && setResultado(r))
      .catch((e: unknown) => vigente && setError(normalizarError(e).mensaje))
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [pagina, version, q, categoria, refresco])

  const totalPaginas = resultado
    ? Math.max(1, Math.ceil(resultado.total / POR_PAGINA))
    : 1
  const filtrando = !!(q || categoria)

  return (
    <section aria-labelledby="titulo-obras">
      <h2 id="titulo-obras">Obras registradas</h2>
      <form
        className="filtros"
        role="search"
        onSubmit={(e) => e.preventDefault()}
      >
        <div>
          <label htmlFor="buscar-obra">Buscar</label>
          <input
            id="buscar-obra"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Título, autor, categoría o código CEDIS"
            maxLength={100}
          />
        </div>
        <div>
          <label htmlFor="filtro-categoria">Filtrar por categoría</label>
          <select
            id="filtro-categoria"
            value={categoria}
            onChange={(e) => {
              setCategoria(e.target.value)
              setPagina(1)
            }}
          >
            <option value="">Todas</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {(texto || categoria) && (
          <div className="barra-acciones">
            <button
              type="button"
              className="boton-texto"
              onClick={() => {
                setTexto('')
                setCategoria('')
              }}
            >
              Limpiar
            </button>
          </div>
        )}
      </form>

      {error && (
        <p className="alerta" role="alert">
          {error}
        </p>
      )}
      {!resultado && !error && <p role="status">Cargando…</p>}
      {resultado?.total === 0 && (
        <p className="vacio">
          <strong>
            {filtrando
              ? 'Ninguna obra coincide con la búsqueda'
              : 'Todavía no hay obras registradas'}
          </strong>
          {filtrando
            ? 'Pruebe con otra palabra o limpie los filtros.'
            : 'Registre la primera con el formulario o impórtelas desde Excel.'}
        </p>
      )}
      {resultado && resultado.total > 0 && (
        <>
          <div className="tabla-contenedor" aria-busy={cargando}>
            <table className="tabla">
              <caption>
                {resultado.total} obra{resultado.total === 1 ? '' : 's'}
                {filtrando &&
                  (resultado.total === 1 ? ' encontrada' : ' encontradas')}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Título</th>
                  <th scope="col">Autores</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Publicación</th>
                  <th scope="col">Edición</th>
                  <th scope="col">Disponibles</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {resultado.data.map((o) => (
                  <Fragment key={o.id}>
                    <tr className={abierta === o.id ? 'fila-abierta' : ''}>
                      <td>
                        <strong>{o.titulo}</strong>
                      </td>
                      <td>{o.autores.join(', ')}</td>
                      <td>{o.categoria}</td>
                      <td className="nowrap">
                        {formatearFecha(o.fechaPublicacion)}
                      </td>
                      <td>
                        {o.anioEdicion}
                        {o.volumen !== null && ` · Vol. ${o.volumen}`}
                      </td>
                      <td>
                        <span
                          className={`estado ${o.disponibilidad > 0 ? 'ok' : 'apagado'}`}
                        >
                          {o.disponibilidad} / {o.totalEjemplares}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="boton-texto"
                          aria-label={`Ejemplares de ${o.titulo}`}
                          aria-expanded={abierta === o.id}
                          aria-controls={`detalle-${o.id}`}
                          onClick={() =>
                            setAbierta((a) => (a === o.id ? null : o.id))
                          }
                        >
                          {abierta === o.id ? 'Cerrar' : 'Ejemplares'}
                        </button>
                      </td>
                    </tr>
                    {abierta === o.id && (
                      <tr className="fila-panel" id={`detalle-${o.id}`}>
                        <td colSpan={7}>
                          <DetalleObra
                            obraId={o.id}
                            categorias={categorias}
                            onCambio={() => {
                              setRefresco((r) => r + 1)
                              onCambio()
                            }}
                          />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="paginacion" aria-label="Paginación">
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setPagina((p) => p - 1)}
              disabled={pagina <= 1}
            >
              Anterior
            </button>
            <span>
              Página {pagina} de {totalPaginas}
            </span>
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setPagina((p) => p + 1)}
              disabled={pagina >= totalPaginas}
            >
              Siguiente
            </button>
          </nav>
        </>
      )}
    </section>
  )
}
