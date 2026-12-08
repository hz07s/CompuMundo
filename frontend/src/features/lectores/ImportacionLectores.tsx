import { useRef, useState, type DragEvent } from 'react'
import { normalizarError } from '../../services/apiError'
import { guardarArchivo } from '../../services/descargas'
import { lectoresApi } from './lectoresApi'
import {
  NOMBRE_CATEGORIA,
  type AccionImportacionLector,
  type ResultadoImportacionLectores,
  type VistaPreviaLectores,
} from './types'

const MAX_BYTES = 5 * 1024 * 1024
const FILAS_VISIBLES = 300
const EXTENSIONES = /\.(xlsx|csv)$/i

const ACCION: Record<
  AccionImportacionLector,
  { texto: string; clase: string }
> = {
  NUEVO: { texto: 'Nuevo', clase: 'ok' },
  EXISTENTE: { texto: 'Ya registrado', clase: 'apagado' },
  ERROR: { texto: 'Con error', clase: 'critico' },
}

const plural = (n: number, singular: string, plural: string) =>
  `${n} ${n === 1 ? singular : plural}`

interface Props {
  onImportado: () => void
}

/**
 * Carga de la nómina de lectores (ADR-022): al inicio del semestre, la lista
 * de matriculados del sistema académico. Plantilla → archivo → vista previa
 * → registro de los lectores nuevos. Los ya registrados se omiten.
 */
export default function ImportacionLectores({ onImportado }: Props) {
  const entrada = useRef<HTMLInputElement>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [vista, setVista] = useState<VistaPreviaLectores | null>(null)
  const [resultado, setResultado] =
    useState<ResultadoImportacionLectores | null>(null)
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
        await lectoresApi.plantilla(formato),
        `plantilla-lectores.${formato}`,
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
      const v = await lectoresApi.vistaPrevia(elegido)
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
    setOcupado('Registrando…')
    try {
      setResultado(await lectoresApi.importar(archivo))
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
    const { resumen } = resultado
    return (
      <section
        className="resultado"
        role="status"
        aria-label="Importación terminada"
      >
        <h2>Importación terminada</h2>
        <p>
          Se registraron{' '}
          <strong>
            {plural(resultado.registrados, 'lector nuevo', 'lectores nuevos')}
          </strong>
          {resumen.existentes > 0 &&
            `; ${plural(resumen.existentes, 'ya estaba registrado y se omitió', 'ya estaban registrados y se omitieron')}`}
          .
        </p>
        {resumen.filasConError > 0 && (
          <p className="aviso">
            {plural(
              resumen.filasConError,
              'fila no se importó',
              'filas no se importaron',
            )}{' '}
            por errores. Corríjalas en su archivo y súbalas de nuevo: los ya
            registrados se omitirán.
          </p>
        )}
        <div className="barra-acciones izquierda">
          <button type="button" className="boton-texto" onClick={reiniciar}>
            Importar otro archivo
          </button>
        </div>
      </section>
    )
  }

  const filas =
    vista?.filas.filter((f) => !soloErrores || f.accion === 'ERROR') ?? []

  return (
    <section
      className="formulario importacion"
      aria-labelledby="titulo-importacion-lectores"
    >
      <h2 id="titulo-importacion-lectores">Importar la nómina de lectores</h2>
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
          , o use directamente la lista de matriculados si tiene las columnas
          DNI, Apellidos, Nombres, Categoría y Fecha de nacimiento.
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
            aria-describedby="ayuda-archivo-lectores"
          />
          <strong>
            {ocupado ?? 'Arrastre el archivo aquí o haga clic para elegirlo'}
          </strong>
          <span id="ayuda-archivo-lectores" className="ayuda">
            Excel (.xlsx) o CSV, hasta 5 MB y 3000 filas.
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
              <span className="indicador-etiqueta">Lectores nuevos</span>
              <span className="indicador-valor">{vista.resumen.nuevos}</span>
            </li>
            <li className="indicador">
              <span className="indicador-etiqueta">Ya registrados</span>
              <span className="indicador-valor">
                {vista.resumen.existentes}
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
              {vista.resumen.nuevos > 0
                ? 'Las filas con error no se importarán. Puede registrar ahora los válidos y luego subir las filas corregidas.'
                : 'Ningún lector nuevo se puede registrar. Corrija los errores en su archivo y vuelva a subirlo.'}
            </p>
          )}

          <div className="barra-acciones izquierda">
            <button
              type="button"
              className="boton-primario"
              onClick={() => void importar()}
              disabled={!!ocupado || vista.resumen.nuevos === 0}
            >
              {ocupado ??
                `Registrar ${plural(vista.resumen.nuevos, 'lector', 'lectores')}`}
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
              <caption className="sr-only">Vista previa de la nómina</caption>
              <thead>
                <tr>
                  <th scope="col">Fila</th>
                  <th scope="col">Resultado</th>
                  <th scope="col">Apellidos y nombres</th>
                  <th scope="col">DNI</th>
                  <th scope="col">Código</th>
                  <th scope="col">Categoría</th>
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
                      <strong>
                        {[f.apellidos, f.nombres].filter(Boolean).join(', ') ||
                          '—'}
                      </strong>
                      {f.esMenor && <span className="etiqueta">Menor</span>}
                    </td>
                    <td className="nowrap">{f.dni || '—'}</td>
                    <td className="nowrap">{f.codigo ?? '—'}</td>
                    <td>
                      {f.categoria ? NOMBRE_CATEGORIA[f.categoria] : '—'}
                      {f.escuela && (
                        <span className="ayuda bloque">{f.escuela}</span>
                      )}
                    </td>
                    <td>
                      {f.errores.length > 0 && (
                        <ul className="observaciones errores">
                          {f.errores.map((m, i) => (
                            <li key={i}>{m}</li>
                          ))}
                        </ul>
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
