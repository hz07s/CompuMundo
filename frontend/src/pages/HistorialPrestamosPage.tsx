import { useEffect, useState, type FormEvent } from 'react'
import { prestamosApi } from '../features/prestamos/prestamosApi'
import {
  formatearFecha,
  NOMBRE_ESTADO_PRESTAMO,
  type EstadoPrestamo,
  type PrestamosPaginados,
} from '../features/prestamos/types'
import { normalizarError } from '../services/apiError'
import { guardarArchivo, hoyLima, obtenerArchivo } from '../services/descargas'

const POR_PAGINA = 15
const ESTADOS = Object.keys(NOMBRE_ESTADO_PRESTAMO) as EstadoPrestamo[]
const CLASE_ESTADO: Record<EstadoPrestamo, string> = {
  VIGENTE: 'ok',
  VENCIDO: 'critico',
  DEVUELTO: 'apagado',
}

interface Filtros {
  estado: EstadoPrestamo | ''
  q: string
  desde: string
  hasta: string
}
const SIN_FILTROS: Filtros = { estado: '', q: '', desde: '', hasta: '' }

/**
 * HU-008 · Consultar y filtrar préstamos (RF-05): historial de préstamos con
 * filtros por estado, rango de fechas del préstamo y búsqueda por ejemplar,
 * título, lector o últimos 4 dígitos del DNI. Lo usan ambos roles.
 */
export default function HistorialPrestamosPage() {
  const [form, setForm] = useState<Filtros>(SIN_FILTROS)
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS)
  const [pagina, setPagina] = useState(1)
  const [resultado, setResultado] = useState<PrestamosPaginados | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [errorFechas, setErrorFechas] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    let vigente = true
    setError(null)
    setCargando(true)
    prestamosApi
      .consultar({ ...filtros, page: pagina, limit: POR_PAGINA })
      .then((r) => vigente && setResultado(r))
      .catch((e: unknown) => vigente && setError(normalizarError(e).mensaje))
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [filtros, pagina])

  const cambiar = <K extends keyof Filtros>(campo: K, valor: Filtros[K]) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrorFechas(null)
  }

  function buscar(e: FormEvent) {
    e.preventDefault()
    if (form.desde && form.hasta && form.desde > form.hasta) {
      setErrorFechas('La fecha final no puede ser anterior a la fecha inicial')
      return
    }
    setPagina(1)
    setFiltros({ ...form, q: form.q.trim() })
  }

  /** Exporta lo que se ve en pantalla: los filtros aplicados, sin paginar. */
  async function exportar() {
    setError(null)
    setExportando(true)
    try {
      const blob = await obtenerArchivo('/prestamos/exportacion.xlsx', {
        ...filtros,
      })
      guardarArchivo(blob, `prestamos-${hoyLima()}.xlsx`)
    } catch (e) {
      setError(normalizarError(e).mensaje)
    } finally {
      setExportando(false)
    }
  }

  function limpiar() {
    setForm(SIN_FILTROS)
    setErrorFechas(null)
    setPagina(1)
    setFiltros(SIN_FILTROS)
  }

  const totalPaginas = resultado
    ? Math.max(1, Math.ceil(resultado.total / POR_PAGINA))
    : 1
  const filtrando = Object.values(filtros).some(Boolean)

  return (
    <main className="page">
      <div className="encabezado-pagina">
        <div>
          <h1>Historial de préstamos</h1>
          <p className="subtitulo">
            Consulte los préstamos registrados. Los vencidos se actualizan al
            consultar y el DNI del lector se muestra enmascarado.
          </p>
        </div>
        <button
          type="button"
          className="boton-secundario"
          onClick={() => void exportar()}
          disabled={exportando || !resultado?.total}
        >
          {exportando ? 'Exportando…' : 'Exportar a Excel'}
        </button>
      </div>

      <form className="filtros" role="search" onSubmit={buscar} noValidate>
        <div>
          <label htmlFor="q">Buscar</label>
          <input
            id="q"
            type="search"
            value={form.q}
            onChange={(e) => cambiar('q', e.target.value)}
            placeholder="Código, título, lector o últimos 4 dígitos del DNI"
            maxLength={100}
          />
        </div>
        <div>
          <label htmlFor="estado">Estado</label>
          <select
            id="estado"
            value={form.estado}
            onChange={(e) =>
              cambiar('estado', e.target.value as EstadoPrestamo | '')
            }
          >
            <option value="">Todos</option>
            {ESTADOS.map((e) => (
              <option key={e} value={e}>
                {NOMBRE_ESTADO_PRESTAMO[e]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="desde">Prestado desde</label>
          <input
            id="desde"
            type="date"
            value={form.desde}
            onChange={(e) => cambiar('desde', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="hasta">Hasta</label>
          <input
            id="hasta"
            type="date"
            value={form.hasta}
            onChange={(e) => cambiar('hasta', e.target.value)}
            aria-invalid={!!errorFechas}
            aria-describedby="error-fechas"
          />
        </div>
        <div className="barra-acciones">
          <button type="submit" className="boton-secundario">
            Buscar
          </button>
          {(filtrando || Object.values(form).some(Boolean)) && (
            <button type="button" className="boton-texto" onClick={limpiar}>
              Limpiar filtros
            </button>
          )}
        </div>
      </form>
      <span id="error-fechas" className="error-campo">
        {errorFechas}
      </span>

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
              ? 'Ningún préstamo coincide con los filtros'
              : 'Todavía no hay préstamos registrados'}
          </strong>
          {filtrando
            ? 'Cambie los filtros o límpielos para ver todo el historial.'
            : 'Los préstamos aparecerán aquí al registrarlos.'}
        </p>
      )}
      {resultado && resultado.total > 0 && (
        <>
          <div className="tabla-contenedor" aria-busy={cargando}>
            <table className="tabla">
              <caption>
                {resultado.total} préstamo{resultado.total === 1 ? '' : 's'}
                {filtrando &&
                  (resultado.total === 1 ? ' encontrado' : ' encontrados')}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Ejemplar</th>
                  <th scope="col">Lector</th>
                  <th scope="col">Prestado</th>
                  <th scope="col">Vence</th>
                  <th scope="col">Devuelto</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Atraso</th>
                  <th scope="col">Registrado por</th>
                </tr>
              </thead>
              <tbody>
                {resultado.data.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="codigo">{p.ejemplar.codigo}</span>
                      <br />
                      <strong>{p.ejemplar.titulo}</strong>
                    </td>
                    <td>
                      {p.lector.nombres} {p.lector.apellidos}
                      <br />
                      <small>DNI {p.lector.dni}</small>
                    </td>
                    <td className="nowrap">
                      {formatearFecha(p.fechaPrestamo)}
                    </td>
                    <td className="nowrap">
                      {formatearFecha(p.fechaDevolucion)}
                    </td>
                    <td className="nowrap">
                      {p.fechaDevuelto ? formatearFecha(p.fechaDevuelto) : '—'}
                    </td>
                    <td>
                      <span className={`estado ${CLASE_ESTADO[p.estado]}`}>
                        {NOMBRE_ESTADO_PRESTAMO[p.estado]}
                      </span>
                    </td>
                    <td className="nowrap">
                      {p.diasAtraso > 0
                        ? `${p.diasAtraso} día${p.diasAtraso === 1 ? '' : 's'}`
                        : '—'}
                    </td>
                    <td>{p.registradoPor ?? '—'}</td>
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
    </main>
  )
}
