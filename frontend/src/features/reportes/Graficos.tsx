import { useId, useState, type ReactNode } from 'react'
import { formatearNumero, ticksDe } from './escalas'

/** Un dato de un gráfico de una sola serie. */
export interface Dato {
  /** Nombre corto en el eje o la fila. */
  etiqueta: string
  valor: number
  /** Texto extra para la información emergente y la tabla. */
  detalle?: string
}

/** Marco común: título, descripción, el gráfico y su vista de tabla. */
function Figura({
  titulo,
  descripcion,
  datos,
  columnaEtiqueta,
  columnaValor,
  formato,
  children,
}: {
  titulo: string
  descripcion?: string
  datos: Dato[]
  columnaEtiqueta: string
  columnaValor: string
  formato: (n: number) => string
  children: ReactNode
}) {
  const id = useId()
  const conDetalle = datos.some((d) => d.detalle)
  return (
    <figure className="grafico" aria-labelledby={`${id}-titulo`}>
      <figcaption>
        <h3 id={`${id}-titulo`}>{titulo}</h3>
        {descripcion && <p className="ayuda">{descripcion}</p>}
      </figcaption>
      {datos.length === 0 ? (
        <p className="vacio-grafico">Sin préstamos en el periodo.</p>
      ) : (
        <>
          {children}
          <details className="tabla-grafico">
            <summary>Ver como tabla</summary>
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">{columnaEtiqueta}</th>
                  <th scope="col" className="numero">
                    {columnaValor}
                  </th>
                  {conDetalle && <th scope="col">Detalle</th>}
                </tr>
              </thead>
              <tbody>
                {datos.map((d, i) => (
                  <tr key={i}>
                    <td>{d.etiqueta}</td>
                    <td className="numero">{formato(d.valor)}</td>
                    {conDetalle && <td>{d.detalle}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </figure>
  )
}

interface PropsGrafico {
  titulo: string
  descripcion?: string
  datos: Dato[]
  columnaEtiqueta: string
  columnaValor?: string
  formato?: (n: number) => string
}

/**
 * Barras horizontales de una serie, para comparar nombres largos (títulos,
 * categorías). Barra de 14 px con el extremo redondeado y la base recta;
 * el valor va en la punta, en el color del texto.
 */
export function BarrasHorizontales({
  titulo,
  descripcion,
  datos,
  columnaEtiqueta,
  columnaValor = 'Préstamos',
  formato = formatearNumero,
}: PropsGrafico) {
  const maximo = Math.max(1, ...datos.map((d) => d.valor))
  return (
    <Figura
      titulo={titulo}
      descripcion={descripcion}
      datos={datos}
      columnaEtiqueta={columnaEtiqueta}
      columnaValor={columnaValor}
      formato={formato}
    >
      <ul className="barras" role="list">
        {datos.map((d, i) => (
          <li
            key={i}
            className="barra-fila"
            tabIndex={0}
            title={d.detalle ? `${d.etiqueta}: ${d.detalle}` : undefined}
            aria-label={`${d.etiqueta}: ${formato(d.valor)}${d.detalle ? `. ${d.detalle}` : ''}`}
          >
            <span className="barra-etiqueta">{d.etiqueta}</span>
            <span className="barra-pista" aria-hidden="true">
              <span
                className="barra-relleno"
                style={{ width: `${(d.valor / maximo) * 100}%` }}
              />
              <span className="barra-valor">{formato(d.valor)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Figura>
  )
}

const ALTO = 200
const ANCHO = 640
const MARGEN = { arriba: 22, derecha: 8, abajo: 28, izquierda: 40 }

/**
 * Columnas de una serie en el tiempo (meses, días). Eje con ticks redondos y
 * cuadrícula tenue; se rotula solo el valor más alto y el último, el resto
 * aparece al pasar el cursor o con el teclado, y en la tabla.
 */
export function Columnas({
  titulo,
  descripcion,
  datos,
  columnaEtiqueta,
  columnaValor = 'Préstamos',
  formato = formatearNumero,
}: PropsGrafico) {
  const [activo, setActivo] = useState<number | null>(null)
  const ticks = ticksDe(Math.max(0, ...datos.map((d) => d.valor)))
  const tope = ticks[ticks.length - 1] || 1
  const anchoPlot = ANCHO - MARGEN.izquierda - MARGEN.derecha
  const altoPlot = ALTO - MARGEN.arriba - MARGEN.abajo
  const banda = anchoPlot / Math.max(1, datos.length)
  const grosor = Math.min(24, banda * 0.6)
  const y = (v: number) => MARGEN.arriba + altoPlot - (v / tope) * altoPlot
  const iMax = datos.reduce((m, d, i) => (d.valor > datos[m].valor ? i : m), 0)
  const rotular = (i: number) =>
    activo === i || (activo === null && (i === iMax || i === datos.length - 1))
  const dato = activo !== null ? datos[activo] : null

  return (
    <Figura
      titulo={titulo}
      descripcion={descripcion}
      datos={datos}
      columnaEtiqueta={columnaEtiqueta}
      columnaValor={columnaValor}
      formato={formato}
    >
      <div className="columnas">
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          role="img"
          aria-label={`${titulo}: ${datos.map((d) => `${d.etiqueta} ${formato(d.valor)}`).join(', ')}`}
          onMouseLeave={() => setActivo(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                className="cuadricula"
                x1={MARGEN.izquierda}
                x2={ANCHO - MARGEN.derecha}
                y1={y(t)}
                y2={y(t)}
              />
              <text
                className="eje"
                x={MARGEN.izquierda - 6}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
              >
                {formato(t)}
              </text>
            </g>
          ))}
          {datos.map((d, i) => {
            const x = MARGEN.izquierda + banda * i + (banda - grosor) / 2
            const alto = Math.max(0, y(0) - y(d.valor))
            const radio = Math.min(4, alto, grosor / 2)
            return (
              <g key={i}>
                {alto > 0 && (
                  <path
                    className={`columna${activo === i ? ' activa' : ''}`}
                    d={`M${x},${y(0)} V${y(d.valor) + radio} q0,-${radio} ${radio},-${radio} H${x + grosor - radio} q${radio},0 ${radio},${radio} V${y(0)} Z`}
                  />
                )}
                {rotular(i) && (
                  <text
                    className="valor"
                    x={x + grosor / 2}
                    y={y(d.valor) - 6}
                    textAnchor="middle"
                  >
                    {formato(d.valor)}
                  </text>
                )}
                <text
                  className="eje"
                  x={MARGEN.izquierda + banda * i + banda / 2}
                  y={ALTO - 8}
                  textAnchor="middle"
                >
                  {d.etiqueta}
                </text>
                {/* Zona de interacción: toda la banda, más grande que la columna. */}
                <rect
                  className="zona"
                  x={MARGEN.izquierda + banda * i}
                  y={MARGEN.arriba}
                  width={banda}
                  height={altoPlot}
                  tabIndex={0}
                  aria-label={`${d.etiqueta}: ${formato(d.valor)}${d.detalle ? `. ${d.detalle}` : ''}`}
                  onMouseEnter={() => setActivo(i)}
                  onFocus={() => setActivo(i)}
                  onBlur={() => setActivo(null)}
                />
              </g>
            )
          })}
          <line
            className="base"
            x1={MARGEN.izquierda}
            x2={ANCHO - MARGEN.derecha}
            y1={y(0)}
            y2={y(0)}
          />
        </svg>
        {dato && (
          <div
            className="emergente"
            aria-hidden="true"
            style={{
              left: `${((MARGEN.izquierda + banda * (activo! + 0.5)) / ANCHO) * 100}%`,
            }}
          >
            <strong>{dato.etiqueta}</strong>
            <span>
              {formato(dato.valor)} {columnaValor.toLowerCase()}
            </span>
            {dato.detalle && <span>{dato.detalle}</span>}
          </div>
        )}
      </div>
    </Figura>
  )
}
