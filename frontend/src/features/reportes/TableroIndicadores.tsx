import { useEffect, useState, type FormEvent } from 'react'
import { normalizarError } from '../../services/apiError'
import { guardarArchivo, hoyLima } from '../../services/descargas'
import { NOMBRE_CATEGORIA } from '../lectores/types'
import { formatearFecha } from '../prestamos/types'
import { formatearNumero } from './escalas'
import { BarrasHorizontales, Columnas, type Dato } from './Graficos'
import {
  DIAS_SEMANA,
  nombreMes,
  periodosSugeridos,
  type Periodo,
} from './periodos'
import { reportesApi } from './reportesApi'
import type { Indicadores } from './types'

const porcentaje = (n: number) =>
  `${n.toLocaleString('es-PE', { maximumFractionDigits: 1 })} %`

/**
 * ADR-022 · Tablero de indicadores para la jefatura de la biblioteca y la
 * Dirección de Escuela: uso por mes, colección más pedida, puntualidad de
 * las devoluciones y lectores más activos, con exportación a Excel para el
 * informe semestral.
 */
export default function TableroIndicadores() {
  const hoy = hoyLima()
  const sugeridos = periodosSugeridos(hoy)
  const [periodo, setPeriodo] = useState<Pick<Periodo, 'desde' | 'hasta'>>({
    desde: sugeridos[0].desde,
    hasta: sugeridos[0].hasta,
  })
  const [desde, setDesde] = useState(sugeridos[0].desde)
  const [hasta, setHasta] = useState(sugeridos[0].hasta)
  const [datos, setDatos] = useState<Indicadores | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(true)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    let vigente = true
    setCargando(true)
    setError(null)
    reportesApi
      .indicadores(periodo)
      .then((d) => vigente && setDatos(d))
      .catch((e: unknown) => vigente && setError(normalizarError(e).mensaje))
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [periodo])

  function elegir(p: Periodo) {
    setDesde(p.desde)
    setHasta(p.hasta)
    setPeriodo({ desde: p.desde, hasta: p.hasta })
  }

  function aplicar(e: FormEvent) {
    e.preventDefault()
    if (!desde || !hasta) {
      setError('Indique la fecha inicial y la final')
      return
    }
    if (desde > hasta) {
      setError('La fecha inicial no puede ser posterior a la final')
      return
    }
    setPeriodo({ desde, hasta })
  }

  async function exportar() {
    setExportando(true)
    setError(null)
    try {
      guardarArchivo(
        await reportesApi.indicadoresExcel(periodo),
        `indicadores-${periodo.desde}-a-${periodo.hasta}.xlsx`,
      )
    } catch (e) {
      setError(normalizarError(e).mensaje)
    } finally {
      setExportando(false)
    }
  }

  const cruzaAnios =
    !!datos && datos.desde.slice(0, 4) !== datos.hasta.slice(0, 4)
  const k = datos?.kpis

  return (
    <>
      <form className="filtros" onSubmit={aplicar} aria-label="Periodo">
        <div className="periodos" role="group" aria-label="Periodos rápidos">
          {sugeridos.map((p) => {
            const elegido =
              p.desde === periodo.desde && p.hasta === periodo.hasta
            return (
              <button
                key={p.clave}
                type="button"
                className={`chip${elegido ? ' activo' : ''}`}
                aria-pressed={elegido}
                onClick={() => elegir(p)}
              >
                {p.nombre}
              </button>
            )
          })}
        </div>
        <div>
          <label htmlFor="indicadores-desde">Desde</label>
          <input
            id="indicadores-desde"
            type="date"
            value={desde}
            max={hoy}
            onChange={(e) => setDesde(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="indicadores-hasta">Hasta</label>
          <input
            id="indicadores-hasta"
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
          />
        </div>
        <div className="barra-acciones">
          <button type="submit" className="boton-secundario">
            Aplicar
          </button>
          <button
            type="button"
            className="boton-secundario"
            onClick={() => void exportar()}
            disabled={exportando || !datos}
          >
            {exportando ? 'Exportando…' : 'Exportar a Excel'}
          </button>
        </div>
      </form>

      {error && (
        <p className="alerta" role="alert">
          {error}
        </p>
      )}
      {cargando && !datos && <p role="status">Cargando indicadores…</p>}

      {datos && k && (
        <div aria-busy={cargando} className="tablero">
          <p className="ayuda">
            Préstamos del {formatearFecha(datos.desde)} al{' '}
            {formatearFecha(datos.hasta)} (por fecha del préstamo).
          </p>
          <ul className="indicadores" aria-label="Indicadores principales">
            <li className="indicador">
              <span className="indicador-etiqueta">Préstamos</span>
              <span className="indicador-valor">
                {formatearNumero(k.prestamos)}
              </span>
              <span className="indicador-detalle">
                {formatearNumero(k.lectoresAtendidos)} lectores atendidos
              </span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Devoluciones tardías</span>
              <span className="indicador-valor">
                {k.tasaAtraso === null ? '—' : porcentaje(k.tasaAtraso)}
              </span>
              <span className="indicador-detalle">
                {formatearNumero(k.devueltosConAtraso)} de{' '}
                {formatearNumero(k.devueltos)} devueltos
              </span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Uso de la colección</span>
              <span className="indicador-valor">
                {k.usoColeccion === null ? '—' : porcentaje(k.usoColeccion)}
              </span>
              <span className="indicador-detalle">
                de los ejemplares salió al menos una vez
              </span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Duración promedio</span>
              <span className="indicador-valor">
                {k.promedioDiasPrestamo === null
                  ? '—'
                  : k.promedioDiasPrestamo.toLocaleString('es-PE')}
                <small>días</small>
              </span>
              <span className="indicador-detalle">
                {formatearNumero(k.renovados)} préstamos renovados
              </span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Prestados hoy</span>
              <span className="indicador-valor">
                {formatearNumero(k.activosHoy)}
              </span>
              <span className="indicador-detalle">
                {k.vencidosHoy > 0 ? (
                  <span className="estado critico">
                    {formatearNumero(k.vencidosHoy)} vencidos
                  </span>
                ) : (
                  'Ninguno vencido'
                )}
              </span>
            </li>
          </ul>

          <div className="graficos">
            <Columnas
              titulo="Préstamos por mes"
              descripcion="Al pasar el cursor: devoluciones y atrasos del mes."
              columnaEtiqueta="Mes"
              datos={datos.porMes.map((m): Dato => ({
                etiqueta: nombreMes(m.mes, cruzaAnios),
                valor: m.prestamos,
                detalle: `${formatearNumero(m.devueltos)} devueltos, ${formatearNumero(m.conAtraso)} con atraso`,
              }))}
            />
            <Columnas
              titulo="Devoluciones tardías por mes"
              descripcion="Porcentaje de los préstamos devueltos de cada mes."
              columnaEtiqueta="Mes"
              columnaValor="% tardías"
              formato={(n) => `${Math.round(n)} %`}
              datos={datos.porMes.map((m): Dato => ({
                etiqueta: nombreMes(m.mes, cruzaAnios),
                valor: m.devueltos
                  ? Math.round((m.conAtraso / m.devueltos) * 1000) / 10
                  : 0,
                detalle: `${formatearNumero(m.conAtraso)} de ${formatearNumero(m.devueltos)} devueltos`,
              }))}
            />
            <BarrasHorizontales
              titulo="Obras más pedidas"
              descripcion="Si una obra se pide mucho y tiene pocos ejemplares, conviene adquirir más."
              columnaEtiqueta="Obra"
              datos={datos.obrasMasPedidas.map((o) => ({
                etiqueta: o.titulo,
                valor: o.prestamos,
                detalle: `${o.autores} · ${o.ejemplares} ejemplar${o.ejemplares === 1 ? '' : 'es'}`,
              }))}
            />
            <BarrasHorizontales
              titulo="Préstamos por categoría"
              columnaEtiqueta="Categoría"
              datos={datos.porCategoriaObra.map((c) => ({
                etiqueta: c.categoria,
                valor: c.prestamos,
              }))}
            />
            <BarrasHorizontales
              titulo="Préstamos por tipo de lector"
              columnaEtiqueta="Tipo de lector"
              datos={datos.porCategoriaLector.map((c) => ({
                etiqueta: NOMBRE_CATEGORIA[c.categoria] ?? c.categoria,
                valor: c.prestamos,
              }))}
            />
            <Columnas
              titulo="Préstamos por día de la semana"
              descripcion="Ayuda a planificar los turnos de atención."
              columnaEtiqueta="Día"
              datos={datos.porDiaSemana.map((d) => ({
                etiqueta: DIAS_SEMANA[d.dia]?.slice(0, 3) ?? String(d.dia),
                valor: d.prestamos,
                detalle: DIAS_SEMANA[d.dia],
              }))}
            />
          </div>

          <section aria-labelledby="titulo-lectores-activos">
            <h3 id="titulo-lectores-activos">Lectores más activos</h3>
            {datos.lectoresMasActivos.length === 0 ? (
              <p className="vacio-grafico">Sin préstamos en el periodo.</p>
            ) : (
              <div className="tabla-contenedor">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th scope="col">Lector</th>
                      <th scope="col">DNI</th>
                      <th scope="col">Código</th>
                      <th scope="col">Tipo</th>
                      <th scope="col" className="numero">
                        Préstamos
                      </th>
                      <th scope="col" className="numero">
                        Con atraso
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.lectoresMasActivos.map((l, i) => (
                      <tr key={i}>
                        <td>{l.nombre}</td>
                        <td className="nowrap">{l.dni}</td>
                        <td className="nowrap">{l.codigo ?? '—'}</td>
                        <td>{NOMBRE_CATEGORIA[l.categoria]}</td>
                        <td className="numero">{l.prestamos}</td>
                        <td className="numero">{l.conAtraso}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  )
}
