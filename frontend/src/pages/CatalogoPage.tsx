import { useCallback, useEffect, useState } from 'react'
import ImportacionCatalogo from '../features/catalogo/ImportacionCatalogo'
import ListadoObras from '../features/catalogo/ListadoObras'
import ObraRegistrada from '../features/catalogo/ObraRegistrada'
import RegistroObraForm from '../features/catalogo/RegistroObraForm'
import { obrasApi } from '../features/catalogo/obrasApi'
import type { ObraDetalle } from '../features/catalogo/types'
import { normalizarError } from '../services/apiError'
import { guardarArchivo, hoyLima } from '../services/descargas'

type Modo = 'una' | 'archivo'

/**
 * Módulo del Bibliotecario: registro de obras de una en una (HU-002) o en
 * lote desde Excel/CSV (ADR-021), búsqueda y gestión de ejemplares.
 */
export default function CatalogoPage() {
  const [modo, setModo] = useState<Modo>('una')
  const [registrada, setRegistrada] = useState<ObraDetalle | null>(null)
  const [version, setVersion] = useState(0)
  const [categorias, setCategorias] = useState<string[]>([])
  const [exportando, setExportando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargarCategorias = useCallback(() => {
    // Sin categorías el formulario igual funciona: no se muestra error.
    obrasApi
      .categorias()
      .then(setCategorias)
      .catch(() => undefined)
  }, [])

  useEffect(cargarCategorias, [cargarCategorias])

  const recargar = () => {
    setVersion((v) => v + 1)
    cargarCategorias()
  }

  async function exportar() {
    setError(null)
    setExportando(true)
    try {
      guardarArchivo(await obrasApi.exportar(), `catalogo-${hoyLima()}.xlsx`)
    } catch (e) {
      setError(normalizarError(e).mensaje)
    } finally {
      setExportando(false)
    }
  }

  const pestana = (valor: Modo, texto: string) => (
    <button
      type="button"
      role="tab"
      id={`pestana-${valor}`}
      aria-selected={modo === valor}
      aria-controls={`panel-${valor}`}
      className={`pestana${modo === valor ? ' activa' : ''}`}
      onClick={() => setModo(valor)}
    >
      {texto}
    </button>
  )

  return (
    <main className="page">
      <div className="encabezado-pagina">
        <div>
          <h1>Catálogo</h1>
          <p className="subtitulo">
            Registre obras con sus ejemplares; cada ejemplar recibe un código
            único. Para cargar muchas a la vez, use un archivo de Excel.
          </p>
        </div>
        <button
          type="button"
          className="boton-secundario"
          onClick={() => void exportar()}
          disabled={exportando}
        >
          {exportando ? 'Exportando…' : 'Exportar catálogo a Excel'}
        </button>
      </div>
      {error && (
        <p className="alerta" role="alert">
          {error}
        </p>
      )}

      <div className="pestanas" role="tablist" aria-label="Forma de registro">
        {pestana('una', 'Registrar una obra')}
        {pestana('archivo', 'Importar desde archivo')}
      </div>

      {modo === 'una' ? (
        <div
          className="catalogo"
          role="tabpanel"
          id="panel-una"
          aria-labelledby="pestana-una"
        >
          <RegistroObraForm
            categorias={categorias}
            onRegistrada={(obra) => {
              setRegistrada(obra)
              recargar()
            }}
          />
          {registrada && <ObraRegistrada obra={registrada} />}
        </div>
      ) : (
        <div
          className="importacion-contenedor"
          role="tabpanel"
          id="panel-archivo"
          aria-labelledby="pestana-archivo"
        >
          <ImportacionCatalogo onImportado={recargar} />
        </div>
      )}

      <ListadoObras
        version={version}
        categorias={categorias}
        onCambio={cargarCategorias}
      />
    </main>
  )
}
