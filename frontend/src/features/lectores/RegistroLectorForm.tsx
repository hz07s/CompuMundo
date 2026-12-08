import { useState, type FormEvent } from 'react'
import { normalizarError } from '../../services/apiError'
import { enfocarPrimerError } from '../../services/enfocarError'
import { hoyEnLima } from '../catalogo/validarObra'
import { lectoresApi } from './lectoresApi'
import {
  CATEGORIAS_LECTOR,
  NOMBRE_CATEGORIA,
  type CategoriaLector,
  type LectorRegistrado,
} from './types'
import {
  esMenor,
  validarLector,
  type ErroresLector,
  type FormularioLector,
} from './validarLector'

const VACIO: FormularioLector = {
  dni: '',
  nombres: '',
  apellidos: '',
  categoria: '',
  fechaNacimiento: '',
  codigo: '',
  escuela: '',
  apoderadoDni: '',
  apoderadoNombre: '',
  consentimientoApoderado: false,
}

interface Props {
  /** Alta (HU-003) o, si se indica `lector`, edición (HU-011). */
  onRegistrado: (lector: LectorRegistrado) => void
  lector?: LectorRegistrado
  onCancelar?: () => void
  /** Escuelas en uso, para sugerirlas. */
  escuelas?: string[]
}

function desdeLector(l: LectorRegistrado): FormularioLector {
  return {
    dni: '',
    nombres: l.nombres,
    apellidos: l.apellidos,
    categoria: l.categoria,
    fechaNacimiento: l.fechaNacimiento,
    codigo: l.codigo ?? '',
    escuela: l.escuela ?? '',
    apoderadoDni: '',
    apoderadoNombre: l.apoderadoNombre ?? '',
    consentimientoApoderado: l.consentimientoApoderado,
  }
}

/**
 * Formulario de alta (HU-003) y edición (HU-011) de lector. La sección del
 * apoderado solo aparece si es menor (RN-09). En la edición el DNI se muestra
 * enmascarado y solo se envía si se escribe uno nuevo para corregirlo.
 */
export default function RegistroLectorForm({
  onRegistrado,
  lector,
  onCancelar,
  escuelas = [],
}: Props) {
  const editando = !!lector
  const [form, setForm] = useState<FormularioLector>(
    lector ? desdeLector(lector) : VACIO,
  )
  const [errores, setErrores] = useState<ErroresLector>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const menor = esMenor(form.fechaNacimiento)

  const cambiar = <K extends keyof FormularioLector>(
    campo: K,
    valor: FormularioLector[K],
  ) => {
    setForm((f) => ({ ...f, [campo]: valor }))
    setErrores((e) => ({ ...e, [campo]: undefined }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const formulario = e.currentTarget as HTMLFormElement
    setErrorGeneral(null)
    const nuevos = validarLector(form, new Date(), {
      dniOpcional: editando,
      apoderadoDniOpcional: editando && !!lector?.apoderadoDni,
    })
    setErrores(nuevos)
    if (Object.keys(nuevos).length) return enfocarPrimerError(formulario)

    const dni = form.dni.trim()
    const apoderadoDni = form.apoderadoDni.trim()
    const datos = {
      nombres: form.nombres.trim(),
      apellidos: form.apellidos.trim(),
      categoria: form.categoria as CategoriaLector,
      fechaNacimiento: form.fechaNacimiento,
      ...(form.codigo?.trim() && { codigo: form.codigo.trim().toUpperCase() }),
      ...(form.escuela?.trim() && { escuela: form.escuela.trim() }),
      ...(menor && {
        ...(apoderadoDni && { apoderadoDni }),
        apoderadoNombre: form.apoderadoNombre.trim(),
        consentimientoApoderado: form.consentimientoApoderado,
      }),
    }
    setEnviando(true)
    try {
      const guardado = lector
        ? await lectoresApi.actualizar(lector.id, {
            ...datos,
            ...(dni && { dni }),
          })
        : await lectoresApi.crear({ ...datos, dni })
      if (!editando) setForm(VACIO)
      onRegistrado(guardado)
    } catch (error) {
      const { status, mensaje, campos } = normalizarError(error)
      // Un DNI o código repetido (409) se señala junto a su campo.
      setErrores(
        status === 409
          ? /código/i.test(mensaje)
            ? { codigo: mensaje }
            : { dni: mensaje }
          : (campos as ErroresLector),
      )
      setErrorGeneral(mensaje)
      enfocarPrimerError(formulario)
    } finally {
      setEnviando(false)
    }
  }

  const props = (campo: keyof FormularioLector) => ({
    id: campo,
    'aria-invalid': !!errores[campo],
    'aria-describedby': `error-${campo}`,
    disabled: enviando,
  })
  const error = (campo: keyof FormularioLector) => (
    <span id={`error-${campo}`} className="error-campo">
      {errores[campo]}
    </span>
  )

  return (
    <form className="formulario" onSubmit={onSubmit} noValidate>
      <h2>{editando ? 'Editar lector' : 'Registrar lector'}</h2>
      {editando && (
        <p className="ayuda">
          {lector.nombres} {lector.apellidos} · DNI {lector.dni}. Los cambios
          quedan registrados con su usuario.
        </p>
      )}
      {errorGeneral && (
        <p className="alerta" role="alert">
          {errorGeneral}
        </p>
      )}

      <label htmlFor="dni">
        {editando ? (
          <>
            Nuevo DNI <span className="opcional">(solo para corregirlo)</span>
          </>
        ) : (
          'DNI'
        )}
      </label>
      <input
        {...props('dni')}
        value={form.dni}
        onChange={(e) => cambiar('dni', e.target.value)}
        inputMode="numeric"
        maxLength={8}
        autoComplete="off"
      />
      {error('dni')}

      <div className="fila">
        <div>
          <label htmlFor="nombres">Nombres</label>
          <input
            {...props('nombres')}
            value={form.nombres}
            onChange={(e) => cambiar('nombres', e.target.value)}
            maxLength={100}
          />
          {error('nombres')}
        </div>
        <div>
          <label htmlFor="apellidos">Apellidos</label>
          <input
            {...props('apellidos')}
            value={form.apellidos}
            onChange={(e) => cambiar('apellidos', e.target.value)}
            maxLength={100}
          />
          {error('apellidos')}
        </div>
      </div>

      <div className="fila">
        <div>
          <label htmlFor="categoria">Categoría</label>
          <select
            {...props('categoria')}
            value={form.categoria}
            onChange={(e) => cambiar('categoria', e.target.value)}
          >
            <option value="">Seleccione…</option>
            {CATEGORIAS_LECTOR.map((c) => (
              <option key={c} value={c}>
                {NOMBRE_CATEGORIA[c]}
              </option>
            ))}
          </select>
          {error('categoria')}
        </div>
        <div>
          <label htmlFor="fechaNacimiento">Fecha de nacimiento</label>
          <input
            {...props('fechaNacimiento')}
            type="date"
            min="1900-01-01"
            max={hoyEnLima()}
            value={form.fechaNacimiento}
            onChange={(e) => cambiar('fechaNacimiento', e.target.value)}
          />
          {error('fechaNacimiento')}
        </div>
      </div>

      <div className="fila">
        <div>
          <label htmlFor="codigo">
            Código universitario <span className="opcional">(opcional)</span>
          </label>
          <input
            {...props('codigo')}
            value={form.codigo}
            onChange={(e) => cambiar('codigo', e.target.value)}
            maxLength={20}
            autoComplete="off"
            placeholder="CUI del carné"
          />
          {error('codigo')}
        </div>
        <div>
          <label htmlFor="escuela">
            Escuela profesional <span className="opcional">(opcional)</span>
          </label>
          <input
            {...props('escuela')}
            value={form.escuela}
            onChange={(e) => cambiar('escuela', e.target.value)}
            maxLength={100}
            list="escuelas-sugeridas"
          />
          <datalist id="escuelas-sugeridas">
            {escuelas.map((e) => (
              <option key={e} value={e} />
            ))}
          </datalist>
          {error('escuela')}
        </div>
      </div>

      {menor && (
        <fieldset className="apoderado">
          <legend>Datos del apoderado (lector menor de 18 años)</legend>
          <label htmlFor="apoderadoDni">
            DNI del apoderado
            {editando && lector.apoderadoDni && (
              <span className="opcional">
                {' '}
                (actual {lector.apoderadoDni}; vacío para conservarlo)
              </span>
            )}
          </label>
          <input
            {...props('apoderadoDni')}
            value={form.apoderadoDni}
            onChange={(e) => cambiar('apoderadoDni', e.target.value)}
            inputMode="numeric"
            maxLength={8}
            autoComplete="off"
          />
          {error('apoderadoDni')}

          <label htmlFor="apoderadoNombre">Nombre del apoderado</label>
          <input
            {...props('apoderadoNombre')}
            value={form.apoderadoNombre}
            onChange={(e) => cambiar('apoderadoNombre', e.target.value)}
            maxLength={200}
          />
          {error('apoderadoNombre')}

          <label className="casilla" htmlFor="consentimientoApoderado">
            <input
              {...props('consentimientoApoderado')}
              type="checkbox"
              checked={form.consentimientoApoderado}
              onChange={(e) =>
                cambiar('consentimientoApoderado', e.target.checked)
              }
            />
            Consentimiento firmado del apoderado recibido
          </label>
          {error('consentimientoApoderado')}
        </fieldset>
      )}

      <div className="barra-acciones">
        <button type="submit" className="boton-primario" disabled={enviando}>
          {enviando
            ? 'Guardando…'
            : editando
              ? 'Guardar cambios'
              : 'Registrar lector'}
        </button>
        {onCancelar && (
          <button
            type="button"
            className="boton-secundario"
            onClick={onCancelar}
            disabled={enviando}
          >
            Cancelar
          </button>
        )}
      </div>
    </form>
  )
}
