import { useEffect, useState } from 'react'
import ImportacionLectores from '../features/lectores/ImportacionLectores'
import { lectoresApi } from '../features/lectores/lectoresApi'
import LectorRegistrado from '../features/lectores/LectorRegistrado'
import ListadoLectores from '../features/lectores/ListadoLectores'
import RegistroLectorForm from '../features/lectores/RegistroLectorForm'
import type { LectorRegistrado as Lector } from '../features/lectores/types'

/**
 * Módulo del Bibliotecario: registro (HU-003), consulta (HU-009) y edición
 * con auditoría (HU-011) de lectores.
 */
export default function LectoresPage() {
  const [registrado, setRegistrado] = useState<Lector | null>(null)
  const [editando, setEditando] = useState<Lector | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [modo, setModo] = useState<'uno' | 'archivo'>('uno')
  const [escuelas, setEscuelas] = useState<string[]>([])

  useEffect(() => {
    lectoresApi
      .escuelas()
      .then(setEscuelas)
      .catch(() => setEscuelas([]))
  }, [version])

  function editar(lector: Lector) {
    setRegistrado(null)
    setAviso(null)
    setEditando(lector)
    setModo('uno')
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  return (
    <main className="page">
      <h1>Lectores</h1>
      <p className="subtitulo">
        Registre, busque y corrija los datos de estudiantes, docentes y
        administrativos. Al inicio del semestre puede cargar la nómina de
        matriculados desde Excel. Los menores de edad requieren los datos de su
        apoderado.
      </p>
      {!editando && (
        <div className="pestanas" role="tablist" aria-label="Forma de registro">
          {(
            [
              ['uno', 'Registrar un lector'],
              ['archivo', 'Importar nómina'],
            ] as const
          ).map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              role="tab"
              id={`pestana-lectores-${valor}`}
              aria-selected={modo === valor}
              aria-controls={`panel-lectores-${valor}`}
              className={`pestana${modo === valor ? ' activa' : ''}`}
              onClick={() => setModo(valor)}
            >
              {texto}
            </button>
          ))}
        </div>
      )}
      {aviso && (
        <p className="exito" role="status">
          {aviso}
        </p>
      )}
      {modo === 'archivo' && !editando ? (
        <div
          role="tabpanel"
          id="panel-lectores-archivo"
          aria-labelledby="pestana-lectores-archivo"
        >
          <ImportacionLectores onImportado={() => setVersion((v) => v + 1)} />
        </div>
      ) : (
        <div className="catalogo">
          {editando ? (
            <RegistroLectorForm
              key={editando.id}
              lector={editando}
              onRegistrado={(l) => {
                setEditando(null)
                setAviso(
                  `Datos de ${l.nombres} ${l.apellidos} actualizados por ${l.actualizadoPor ?? 'usted'}.`,
                )
                setVersion((v) => v + 1)
              }}
              onCancelar={() => setEditando(null)}
              escuelas={escuelas}
            />
          ) : (
            <RegistroLectorForm
              onRegistrado={(l) => {
                setAviso(null)
                setRegistrado(l)
                setVersion((v) => v + 1)
              }}
              escuelas={escuelas}
            />
          )}
          {registrado && !editando && <LectorRegistrado lector={registrado} />}
        </div>
      )}
      <ListadoLectores version={version} onEditar={editar} />
    </main>
  )
}
