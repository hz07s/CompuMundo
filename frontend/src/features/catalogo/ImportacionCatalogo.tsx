import { useRef, useState, type DragEvent } from 'react'
import { normalizarError } from '../../services/apiError'
import { guardarArchivo } from '../../services/descargas'
import { formatearFecha } from '../prestamos/types'
import {
  descargarCodigosCsv,
  etiquetasDe,
  imprimirEtiquetas,
} from './etiquetas'
import { obrasApi } from './obrasApi'
import type {
  AccionImportacion,
  FilaImportacion,
  ResultadoImportacion,
  VistaPreviaImportacion,
} from './types'

const MAX_BYTES = 5 * 1024 * 1024
const FILAS_VISIBLES = 300
const EXTENSIONES = /\.(xlsx|csv)$/i

const ACCION: Record<AccionImportacion, { texto: string; clase: string }> = {
  NUEVA: { texto: 'Nueva', clase: 'ok' },
  EXISTENTE: { texto: 'Ya existe: suma ejemplares', clase: 'advertencia' },
  REPETIDA: { texto: 'Repetida', clase: 'apagado' },
  ERROR: { texto: 'Con error', clase: 'critico' },
}

const plural = (n: number, singular: string, plural: string) =>
  `${n} ${n === 1 ? singular : plural}`

interface Props {
  onImportado: () => void
}

/**
 * Carga masiva del catálogo (ADR-021): plantilla → archivo → vista previa
 * fila por fila → importación de las filas válidas → etiquetas.
 */
export default function ImportacionCatalogo({ onImportado }: Props) {
  const entrada = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [vista, setVista] = useState<VistaPreviaImportacion | null>(null)
  const [resultado, setResultado] = useState<ResultadoImportacion | null>(null)
  const [soloErrores, setSoloErrores] = useState(false)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [arrastrando, setArrastrando] = useState(false)

  function reiniciar() {
    setArchivo(null)
    setVista(null)
    setResultado(null)
    setError(null)
    if (entrada.current) entrada.current.value = ''
  }

  async function descargarPlantilla(formato: 'xlsx' | 'csv') {
    setError(null)
    try {
      guardarArchivo(
        await obrasApi.plantilla(formato),
        `plantilla-catalogo.${formato}`,
      )
    } catch (e) {
      setError(normalizarError(e).mensaje)
    }
  }

  async function elegir(elegido: File | undefined) {
    if (!elegido) return
    setError(null)
    setResultado(null)
    setVista(null)
    if (!EXTENSIONES.test(elegido.name)) {
      setError('Elija un archivo de Excel (.xlsx) o CSV (.csv)')
      return
    }
    if (elegido.size > MAX_BYTES) {
      setError('El archivo supera 5 MB. Divídalo en varios archivos')
      return
    }
    setArchivo(elegido)
    setOcupado('Revisando el archivo…')
    try {
      const v = await obrasApi.vistaPrevia(elegido)
      setVista(v)
      setSoloErrores(v.resumen.filasConError > 0)
    } catch (e) {
      setArchivo(null)
      setError(normalizarError(e).mensaje)
    } finally {
      setOcupado(null)
    }
  }

  async function importar() {
    if (!archivo) return
    setError(null)
    setOcupado('Importando…')
    try {
      setResultado(await obrasApi.importar(archivo))
      setVista(null)
      onImportado()
    } catch (e) {
      setError(normalizarError(e).mensaje)
    } finally {
      setOcupado(null)
    }
  }

  function soltar(e: DragEvent) {
    e.preventDefault()
    setArrastrando(false)
    void elegir(e.dataTransfer.files[0])
  }

  if (resultado) {
    const etiquetas = etiquetasDe(resultado)
    const nuevas = resultado.obras.filter((o) => !o.existente).length
    const existentes = resultado.obras.length - nuevas
    return (
      <section
        className="resultado"
        role="status"
        aria-label="Importación terminada"
      >
        <h2>Importación terminada</h2>
        <p>
          Se registraron{' '}
          <strong>{plural(nuevas, 'obra nueva', 'obras nuevas')}</strong>
          {existentes > 0 && (
            <>
              {' '}
              y se agregaron ejemplares a{' '}
              <strong>
                {plural(existentes, 'obra existente', 'obras existentes')}
              </strong>
            </>
          )}
          . En total,{' '}
          <strong>{plural(etiquetas.length, 'ejemplar', 'ejemplares')}</strong>{' '}
          con código del <code>{etiquetas[0]?.codigo}</code> al{' '}
          <code>{etiquetas[etiquetas.length - 1]?.codigo}</code>.
        </p>
        {resultado.resumen.filasConError > 0 && (
          <p className="aviso">
            {plural(
              resultado.resumen.filasConError,
              'fila no se importó',
              'filas no se importaron',
            )}{' '}
            por errores. Corríjalas en su archivo y súbalas en otra importación.
          </p>
        )}
        <p>Rotule cada libro con su código antes de ponerlo en el estante.</p>
        <div className="barra-acciones izquierda">
          <button
            type="button"
            className="boton-primario"
            onClick={() => {
              if (!imprimirEtiquetas(etiquetas)) {
                setError(
                  'El navegador bloqueó la ventana de impresión. Permita ventanas emergentes para este sitio.',
                )
              }
            }}
          >
            Imprimir etiquetas
          </button>
          <button
            type="button"
            className="boton-secundario"
            onClick={() => descargarCodigosCsv(etiquetas)}
          >
            Descargar códigos (CSV)
          </button>
          <button type="button" className="boton-texto" onClick={reiniciar}>
            Importar otro archivo
          </button>
        </div>
        {error && (
          <p className="alerta" role="alert">
            {error}
          </p>
        )}
      </section>
    )
  }

  const filas: FilaImportacion[] =
    vista?.filas.filter((f) => !soloErrores || f.accion === 'ERROR') ?? []

  return (
    <section
      className="formulario importacion"
      aria-labelledby="titulo-importacion"
    >
      <h2 id="titulo-importacion">Importar desde Excel o CSV</h2>
      <ol className="pasos">
        <li>
          Descargue la plantilla:{' '}
          <button
            type="button"
            className="boton-texto"
            onClick={() => void descargarPlantilla('xlsx')}
          >
            Excel (.xlsx)
          </button>{' '}
          ·{' '}
          <button
            type="button"
            className="boton-texto"
            onClick={() => void descargarPlantilla('csv')}
          >
            CSV
          </button>
        </li>
        <li>
          Llénela: una fila por obra y, en «Ejemplares», cuántas copias tiene.
        </li>
        <li>
          Súbala aquí y revise la vista previa. Nada se guarda hasta que
          confirme.
        </li>
      </ol>

      {error && (
        <p className="alerta" role="alert">
          {error}
        </p>
      )}

      {!vista && (
        <label
          className={`zona-archivo${arrastrando ? ' activa' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setArrastrando(true)
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={soltar}
          aria-busy={!!ocupado}
        >
          <input
            ref={entrada}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            onChange={(e) => void elegir(e.target.files?.[0])}
            disabled={!!ocupado}
            aria-describedby="ayuda-archivo"
          />
          <strong>
            {ocupado ?? 'Arrastre el archivo aquí o haga clic para elegirlo'}
          </strong>
          <span id="ayuda-archivo" className="ayuda">
            Excel (.xlsx) o CSV, hasta 5 MB y 2000 filas.
          </span>
        </label>
      )}

      {vista && (
        <>
          <p>
            Archivo: <strong>{archivo?.name}</strong> ·{' '}
            {plural(vista.resumen.filas, 'fila', 'filas')}
          </p>
          <ul
            className="indicadores compactos"
            aria-label="Resumen de la vista previa"
          >
            <li className="indicador">
              <span className="indicador-etiqueta">Obras nuevas</span>
              <span className="indicador-valor">
                {vista.resumen.obrasNuevas}
              </span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Obras que ya existen</span>
              <span className="indicador-valor">
                {vista.resumen.obrasExistentes}
              </span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Ejemplares a crear</span>
              <span className="indicador-valor">
                {vista.resumen.ejemplares}
              </span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Filas con error</span>
              <span className="indicador-valor">
                {vista.resumen.filasConError}
              </span>
            </li>
          </ul>

          {vista.resumen.filasConError > 0 && (
            <p className="aviso">
              {vista.resumen.filasValidas > 0
                ? 'Las filas con error no se importarán. Puede importar ahora las válidas y luego subir las corregidas, o corregir el archivo y volver a subirlo.'
                : 'Ninguna fila se puede importar. Corrija los errores en su archivo y vuelva a subirlo.'}
            </p>
          )}

          <div className="barra-acciones izquierda">
            <button
              type="button"
              className="boton-primario"
              onClick={() => void importar()}
              disabled={!!ocupado || vista.resumen.filasValidas === 0}
            >
              {ocupado ??
                `Importar ${plural(vista.resumen.filasValidas, 'fila', 'filas')} (${plural(vista.resumen.ejemplares, 'ejemplar', 'ejemplares')})`}
            </button>
            <button
              type="button"
              className="boton-secundario"
              onClick={reiniciar}
              disabled={!!ocupado}
            >
              Elegir otro archivo
            </button>
            {vista.resumen.filasConError > 0 && (
              <label className="casilla">
                <input
                  type="checkbox"
                  checked={soloErrores}
                  onChange={(e) => setSoloErrores(e.target.checked)}
                />
                Ver solo las filas con error
              </label>
            )}
          </div>

          <div className="tabla-contenedor">
            <table className="tabla">
              <caption className="sr-only">
                Vista previa de la importación
              </caption>
              <thead>
                <tr>
                  <th scope="col">Fila</th>
                  <th scope="col">Resultado</th>
                  <th scope="col">Título</th>
                  <th scope="col">Autores</th>
                  <th scope="col">Categoría</th>
                  <th scope="col">Publicación</th>
                  <th scope="col">Ejemplares</th>
                  <th scope="col">Observaciones</th>
                </tr>
              </thead>
              <tbody>
                {filas.slice(0, FILAS_VISIBLES).map((f) => (
                  <tr key={f.fila}>
                    <td>{f.fila}</td>
                    <td>
                      <span className={`estado ${ACCION[f.accion].clase}`}>
                        {ACCION[f.accion].texto}
                      </span>
                    </td>
                    <td>
                      <strong>{f.titulo || '—'}</strong>
                      {f.volumen !== null && ` · Vol. ${f.volumen}`}
                    </td>
                    <td>{f.autores.join('; ') || '—'}</td>
                    <td>{f.categoria || '—'}</td>
                    <td className="nowrap">
                      {f.fechaPublicacion
                        ? formatearFecha(f.fechaPublicacion)
                        : '—'}
                    </td>
                    <td>{f.cantidad || '—'}</td>
                    <td>
                      {f.errores.length > 0 && (
                        <ul className="observaciones errores">
                          {f.errores.map((m, i) => (
                            <li key={i}>{m}</li>
                          ))}
                        </ul>
                      )}
                      {f.filaOriginal !== undefined && (
                        <span className="ayuda">
                          Se suma a la fila {f.filaOriginal}
                        </span>
                      )}
                      {f.avisos.length > 0 && (
                        <ul className="observaciones">
                          {f.avisos.map((m, i) => (
                            <li key={i}>{m}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filas.length > FILAS_VISIBLES && (
            <p className="ayuda">
              Se muestran las primeras {FILAS_VISIBLES} de {filas.length} filas.
            </p>
          )}
        </>
      )}
    </section>
  )
}
