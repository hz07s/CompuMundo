import { useEffect, useState, type FormEvent } from 'react'
import { normalizarError } from '../../services/apiError'
import { imprimirEtiquetas } from './etiquetas'
import { obrasApi } from './obrasApi'
import type { Ejemplar, ObraDetalle } from './types'
import { MAX_EJEMPLARES, validarObra, type ErroresObra } from './validarObra'

interface Props {
  obraId: string
  categorias: string[]
  /** La obra cambió (ejemplares, datos): el listado debe recargarse. */
  onCambio: () => void
}

interface Edicion {
  titulo: string
  categoria: string
  autores: string
  fechaPublicacion: string
  anioEdicion: string
  volumen: string
}

const aEdicion = (o: ObraDetalle): Edicion => ({
  titulo: o.titulo,
  categoria: o.categoria,
  autores: o.autores.join('; '),
  fechaPublicacion: o.fechaPublicacion,
  anioEdicion: String(o.anioEdicion),
  volumen: o.volumen === null ? '' : String(o.volumen),
})

/**
 * Ficha de una obra dentro del listado: sus ejemplares con estado, agregar
 * copias, dar de baja las perdidas o deterioradas, corregir datos e imprimir
 * las etiquetas.
 */
export default function DetalleObra({ obraId, categorias, onCambio }: Props) {
  const [obra, setObra] = useState<ObraDetalle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [cantidad, setCantidad] = useState('1')
  const [porDarDeBaja, setPorDarDeBaja] = useState<Ejemplar | null>(null)
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [erroresEdicion, setErroresEdicion] = useState<ErroresObra>({})
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    let vigente = true
    obrasApi
      .detalle(obraId)
      .then((o) => vigente && setObra(o))
      .catch((e: unknown) => vigente && setError(normalizarError(e).mensaje))
    return () => {
      vigente = false
    }
  }, [obraId])

  async function ejecutar(
    accion: () => Promise<ObraDetalle>,
    exito: (o: ObraDetalle) => string,
  ) {
    setError(null)
    setMensaje(null)
    setOcupado(true)
    try {
      const o = await accion()
      setObra(o)
      setMensaje(exito(o))
      onCambio()
      return true
    } catch (e) {
      setError(normalizarError(e).mensaje)
      return false
    } finally {
      setOcupado(false)
    }
  }

  async function agregar(e: FormEvent) {
    e.preventDefault()
    const n = Number(cantidad)
    if (!Number.isInteger(n) || n < 1 || n > MAX_EJEMPLARES) {
      setError(`Indique una cantidad entre 1 y ${MAX_EJEMPLARES}`)
      return
    }
    const antes = new Set(obra?.ejemplares.map((x) => x.codigo))
    await ejecutar(
      () => obrasApi.agregarEjemplares(obraId, n),
      (o) => {
        const nuevos = o.ejemplares.filter((x) => !antes.has(x.codigo))
        return `Se agregaron ${nuevos.length} ejemplar${nuevos.length === 1 ? '' : 'es'}: ${nuevos.map((x) => x.codigo).join(', ')}`
      },
    )
    setCantidad('1')
  }

  async function darDeBaja(ejemplar: Ejemplar) {
    const ok = await ejecutar(
      () => obrasApi.darDeBajaEjemplar(obraId, ejemplar.id),
      () => `El ejemplar ${ejemplar.codigo} quedó dado de baja`,
    )
    if (ok) setPorDarDeBaja(null)
  }

  async function guardarEdicion(e: FormEvent) {
    e.preventDefault()
    if (!edicion || !obra) return
    const autores = edicion.autores
      .split(';')
      .map((a) => a.trim())
      .filter(Boolean)
    const errores = validarObra({ ...edicion, autores, cantidad: '1' })
    setErroresEdicion(errores)
    if (Object.keys(errores).length) return
    const ok = await ejecutar(
      () =>
        obrasApi.actualizar(obraId, {
          titulo: edicion.titulo.trim(),
          categoria: edicion.categoria.trim(),
          autores,
          fechaPublicacion: edicion.fechaPublicacion,
          anioEdicion: Number(edicion.anioEdicion),
          volumen: edicion.volumen.trim() ? Number(edicion.volumen) : null,
        }),
      () => 'Datos de la obra actualizados',
    )
    if (ok) setEdicion(null)
  }

  if (!obra) {
    return error ? (
      <p className="alerta" role="alert">
        {error}
      </p>
    ) : (
      <p role="status">Cargando ejemplares…</p>
    )
  }

  const campoEdicion = (
    campo: keyof Edicion,
    etiqueta: string,
    extra: Record<string, unknown> = {},
  ) => (
    <div>
      <label htmlFor={`editar-${campo}`}>{etiqueta}</label>
      <input
        id={`editar-${campo}`}
        value={edicion?.[campo] ?? ''}
        onChange={(e) =>
          setEdicion((x) => x && { ...x, [campo]: e.target.value })
        }
        aria-invalid={!!erroresEdicion[campo as keyof ErroresObra]}
        aria-describedby={`error-editar-${campo}`}
        disabled={ocupado}
        {...extra}
      />
      <span id={`error-editar-${campo}`} className="error-campo">
        {erroresEdicion[campo as keyof ErroresObra]}
      </span>
    </div>
  )

  return (
    <div className="detalle-obra">
      {mensaje && (
        <p className="exito" role="status">
          {mensaje}
        </p>
      )}
      {error && (
        <p className="alerta" role="alert">
          {error}
        </p>
      )}

      <div className="detalle-columnas">
        <div>
          <h3>Ejemplares ({obra.ejemplares.length})</h3>
          {obra.ejemplares.length === 0 ? (
            <p className="ayuda">Esta obra no tiene ejemplares activos.</p>
          ) : (
            <ul className="lista-ejemplares">
              {obra.ejemplares.map((x) => (
                <li key={x.id}>
                  <code>{x.codigo}</code>
                  <span
                    className={`estado ${x.estado === 'DISPONIBLE' ? 'ok' : 'advertencia'}`}
                  >
                    {x.estado === 'DISPONIBLE' ? 'Disponible' : 'Prestado'}
                  </span>
                  {x.estado === 'DISPONIBLE' &&
                    (porDarDeBaja?.id === x.id ? (
                      <span className="confirmacion">
                        ¿Dar de baja por pérdida o deterioro?{' '}
                        <button
                          type="button"
                          className="boton-texto peligro"
                          onClick={() => void darDeBaja(x)}
                          disabled={ocupado}
                        >
                          Sí, dar de baja
                        </button>{' '}
                        <button
                          type="button"
                          className="boton-texto"
                          onClick={() => setPorDarDeBaja(null)}
                        >
                          Cancelar
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="boton-texto peligro"
                        aria-label={`Dar de baja ${x.codigo}`}
                        onClick={() => setPorDarDeBaja(x)}
                        disabled={ocupado}
                      >
                        Dar de baja
                      </button>
                    ))}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="detalle-acciones">
          <form
            className="panel-accion"
            onSubmit={(e) => void agregar(e)}
            noValidate
          >
            <label htmlFor={`cantidad-${obraId}`}>Agregar ejemplares</label>
            <input
              id={`cantidad-${obraId}`}
              type="number"
              min={1}
              max={MAX_EJEMPLARES}
              step={1}
              inputMode="numeric"
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              disabled={ocupado}
            />
            <button
              type="submit"
              className="boton-secundario"
              disabled={ocupado}
            >
              Agregar
            </button>
          </form>
          <div className="barra-acciones izquierda">
            <button
              type="button"
              className="boton-secundario"
              disabled={obra.ejemplares.length === 0}
              onClick={() =>
                imprimirEtiquetas(
                  obra.ejemplares.map((x) => ({
                    codigo: x.codigo,
                    titulo: obra.titulo,
                    volumen: obra.volumen,
                  })),
                )
              }
            >
              Imprimir etiquetas
            </button>
            {!edicion && (
              <button
                type="button"
                className="boton-secundario"
                onClick={() => {
                  setEdicion(aEdicion(obra))
                  setErroresEdicion({})
                }}
              >
                Corregir datos
              </button>
            )}
          </div>
        </div>
      </div>

      {edicion && (
        <form
          className="edicion-obra"
          onSubmit={(e) => void guardarEdicion(e)}
          noValidate
          aria-label="Corregir datos de la obra"
        >
          <div className="fila">
            {campoEdicion('titulo', 'Título', { maxLength: 255 })}
            {campoEdicion('categoria', 'Categoría', {
              maxLength: 100,
              list: 'categorias-catalogo',
            })}
          </div>
          <div className="fila">
            {campoEdicion('autores', 'Autores (separados por ;)')}
          </div>
          <div className="fila">
            {campoEdicion('fechaPublicacion', 'Fecha de publicación', {
              type: 'date',
            })}
            {campoEdicion('anioEdicion', 'Año de edición', {
              type: 'number',
              inputMode: 'numeric',
            })}
            {campoEdicion('volumen', 'Volumen (opcional)', {
              type: 'number',
              min: 1,
              inputMode: 'numeric',
            })}
          </div>
          <div className="barra-acciones izquierda">
            <button type="submit" className="boton-primario" disabled={ocupado}>
              Guardar cambios
            </button>
            <button
              type="button"
              className="boton-texto"
              onClick={() => setEdicion(null)}
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      <datalist id="categorias-catalogo">
        {categorias.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </div>
  )
}
