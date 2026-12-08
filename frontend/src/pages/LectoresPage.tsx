import { useState } from 'react'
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

  function editar(lector: Lector) {
    setRegistrado(null)
    setAviso(null)
    setEditando(lector)
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  return (
    <main className="page">
      <h1>Lectores</h1>
      <p className="subtitulo">
        Registre, busque y corrija los datos de estudiantes, docentes y
        administrativos. Los menores de edad requieren los datos de su
        apoderado.
      </p>
      {aviso && (
        <p className="exito" role="status">
          {aviso}
        </p>
      )}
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
          />
        ) : (
          <RegistroLectorForm
            onRegistrado={(l) => {
              setAviso(null)
              setRegistrado(l)
              setVersion((v) => v + 1)
            }}
          />
        )}
        {registrado && !editando && <LectorRegistrado lector={registrado} />}
      </div>
      <ListadoLectores version={version} onEditar={editar} />
    </main>
  )
}
