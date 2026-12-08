import { useEffect, useState, type FormEvent } from 'react'
import { normalizarError } from '../../services/apiError'
import { formatearFecha } from '../prestamos/types'
import { lectoresApi } from './lectoresApi'
import {
  CATEGORIAS_LECTOR,
  NOMBRE_CATEGORIA,
  type CategoriaLector,
  type LectoresPaginados,
  type LectorRegistrado,
} from './types'

const POR_PAGINA = 10

interface Props {
  /** Cambia al registrar o editar un lector para recargar el listado. */
  version: number
  onEditar: (lector: LectorRegistrado) => void
}

/** «2026-12-07T15:04:00Z» → «07/12/2026» en hora de Lima. */
function fechaDe(instante: string) {
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(instante))
}

/**
 * HU-009 · Consultar y filtrar lectores: búsqueda por nombre, apellido, DNI
 * completo o sus últimos 4 dígitos, filtro por categoría y paginación. El DNI
 * se muestra siempre enmascarado (RNF-02).
 */
export default function ListadoLectores({ version, onEditar }: Props) {
  const [texto, setTexto] = useState('')
  const [categoriaSel, setCategoriaSel] = useState<CategoriaLector | ''>('')
  const [filtros, setFiltros] = useState<{
    q: string
    categoria: CategoriaLector | ''
  }>({ q: '', categoria: '' })
  const [pagina, setPagina] = useState(1)
  const [resultado, setResultado] = useState<LectoresPaginados | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    let vigente = true
    setError(null)
    setCargando(true)
    lectoresApi
      .listar({ ...filtros, page: pagina, limit: POR_PAGINA })
      .then((r) => vigente && setResultado(r))
      .catch((e: unknown) => vigente && setError(normalizarError(e).mensaje))
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [filtros, pagina, version])

  function buscar(e: FormEvent) {
    e.preventDefault()
    setPagina(1)
    setFiltros({ q: texto.trim(), categoria: categoriaSel })
  }

  function limpiar() {
    setTexto('')
    setCategoriaSel('')
    setPagina(1)
    setFiltros({ q: '', categoria: '' })
  }

  const totalPaginas = resultado
    ? Math.max(1, Math.ceil(resultado.total / POR_PAGINA))
    : 1
  const filtrando = !!(filtros.q || filtros.categoria)

  return (
    <section>
      <h2>Lectores registrados</h2>
      <form className="filtros" role="search" onSubmit={buscar}>
        <div>
          <label htmlFor="buscar-lector">Buscar</label>
          <input
            id="buscar-lector"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Nombre, código universitario o últimos 4 dígitos del DNI"
            maxLength={100}
          />
        </div>
        <div>
          <label htmlFor="filtro-categoria">Filtrar por categoría</label>
          <select
            id="filtro-categoria"
            value={categoriaSel}
            onChange={(e) =>
              setCategoriaSel(e.target.value as CategoriaLector | '')
            }
          >
            <option value="">Todas</option>
            {CATEGORIAS_LECTOR.map((c) => (
              <option key={c} value={c}>
                {NOMBRE_CATEGORIA[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="barra-acciones">
          <button type="submit" className="boton-secundario">
            Buscar
          </button>
          {filtrando && (
            <button type="button" className="boton-texto" onClick={limpiar}>
              Limpiar filtros
            </button>
          )}
        </div>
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
              ? 'Ningún lector coincide con la búsqueda'
              : 'Todavía no hay lectores registrados'}
          </strong>
          {filtrando
            ? 'Revise el texto o quite los filtros.'
            : 'Registre el primero con el formulario.'}
        </p>
      )}
      {resultado && resultado.total > 0 && (
        <>
          <div className="tabla-contenedor" aria-busy={cargando}>
            <table className="tabla">
              <caption>
                {resultado.total} lector{resultado.total === 1 ? '' : 'es'}
                {filtrando &&
                  (resultado.total === 1 ? ' encontrado' : ' encontrados')}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Apellidos y nombres</th>
                  <th scope="col">DNI</th>
                  <th scope="col">Código</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Nacimiento</th>
                  <th scope="col">Última modificación</th>
                  <th scope="col">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {resultado.data.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <strong>
                        {l.apellidos}, {l.nombres}
                      </strong>
                      {l.esMenor && <span className="etiqueta">Menor</span>}
                    </td>
                    <td className="nowrap">{l.dni}</td>
                    <td className="nowrap">{l.codigo ?? '—'}</td>
                    <td>
                      {NOMBRE_CATEGORIA[l.categoria]}
                      {l.escuela && (
                        <span className="ayuda bloque">{l.escuela}</span>
                      )}
                    </td>
                    <td className="nowrap">
                      {formatearFecha(l.fechaNacimiento)}
                    </td>
                    <td className="nowrap">
                      {fechaDe(l.actualizadoEn)}
                      {l.actualizadoPor && ` · ${l.actualizadoPor}`}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="boton-texto"
                        onClick={() => onEditar(l)}
                        aria-label={`Editar a ${l.nombres} ${l.apellidos}`}
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="paginacion" aria-label="Paginación">
            <button
              type="button"
              className="boton-secundario"
              onClick={() => setPagina((p) => p - 1)}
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
              onClick={() => setPagina((p) => p + 1)}
              disabled={pagina >= totalPaginas || cargando}
            >
              Siguiente
            </button>
          </nav>
        </>
      )}
    </section>
  )
}
