/** Valores del formulario tal como los escribe el usuario. */
export interface FormularioLector {
  dni: string
  nombres: string
  apellidos: string
  categoria: string
  fechaNacimiento: string
  apoderadoDni: string
  apoderadoNombre: string
  consentimientoApoderado: boolean
  /** Código universitario (CUI) o institucional, opcional (ADR-022). */
  codigo?: string
  /** Escuela profesional o dependencia, opcional. */
  escuela?: string
}

export type ErroresLector = Partial<Record<keyof FormularioLector, string>>

export const EDAD_MAYORIA = 18
export const MENSAJE_FORMATO_DNI =
  'El DNI debe tener exactamente 8 dígitos numéricos'

const FORMATO_DNI = /^\d{8}$/
/** Igual que el backend: de 4 a 20 letras, dígitos o guiones. */
const FORMATO_CODIGO = /^[A-Za-z0-9-]{4,20}$/
/** Letras (con tildes y ñ), espacios, apóstrofo, punto y guion: igual que el backend. */
const NOMBRE_PERSONA = /^[\p{L}][\p{L}\p{M} '.-]*$/u
const MENSAJE_NOMBRE = 'solo admite letras, espacios, apóstrofos y guiones'
export const FECHA_NACIMIENTO_MINIMA = '1900-01-01'

export interface OpcionesValidacion {
  /** En la edición (HU-011) el DNI solo se envía si se corrige. */
  dniOpcional?: boolean
  /** En la edición, si el apoderado ya tiene DNI registrado se conserva al dejarlo vacío. */
  apoderadoDniOpcional?: boolean
}

/** Años cumplidos a `hoy`; null si la fecha está vacía o no existe en el calendario. */
export function calcularEdad(fecha: string, hoy: Date = new Date()) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha)
  if (!partes) return null
  const [anio, mes, dia] = partes.slice(1).map(Number)
  const nacimiento = new Date(Date.UTC(anio, mes - 1, dia))
  const existe =
    nacimiento.getUTCFullYear() === anio &&
    nacimiento.getUTCMonth() === mes - 1 &&
    nacimiento.getUTCDate() === dia
  if (!existe) return null

  const hoyAnio = hoy.getFullYear()
  const hoyMes = hoy.getMonth() + 1
  const hoyDia = hoy.getDate()
  let edad = hoyAnio - anio
  if (hoyMes < mes || (hoyMes === mes && hoyDia < dia)) edad -= 1
  return edad
}

/** Menor de 18 años a la fecha indicada (RN-09). Sin fecha válida no se asume menor. */
export function esMenor(fecha: string, hoy: Date = new Date()) {
  const edad = calcularEdad(fecha, hoy)
  return edad !== null && edad >= 0 && edad < EDAD_MAYORIA
}

/** Mismas reglas que el backend (ST-22), para avisar antes de enviar. */
export function validarLector(
  form: FormularioLector,
  hoy: Date = new Date(),
  {
    dniOpcional = false,
    apoderadoDniOpcional = false,
  }: OpcionesValidacion = {},
): ErroresLector {
  const errores: ErroresLector = {}
  const dni = form.dni.trim()
  if (!dni) {
    if (!dniOpcional) errores.dni = 'El DNI es obligatorio'
  } else if (!FORMATO_DNI.test(dni)) errores.dni = MENSAJE_FORMATO_DNI

  const nombres = form.nombres.trim()
  if (!nombres) errores.nombres = 'Los nombres son obligatorios'
  else if (!NOMBRE_PERSONA.test(nombres)) {
    errores.nombres = `El nombre ${MENSAJE_NOMBRE}`
  }
  const apellidos = form.apellidos.trim()
  if (!apellidos) errores.apellidos = 'Los apellidos son obligatorios'
  else if (!NOMBRE_PERSONA.test(apellidos)) {
    errores.apellidos = `El apellido ${MENSAJE_NOMBRE}`
  }
  if (!form.categoria) errores.categoria = 'La categoría es obligatoria'
  const codigo = form.codigo?.trim() ?? ''
  if (codigo && !FORMATO_CODIGO.test(codigo)) {
    errores.codigo = 'El código debe tener de 4 a 20 letras, dígitos o guiones'
  }

  if (!form.fechaNacimiento) {
    errores.fechaNacimiento = 'La fecha de nacimiento es obligatoria'
  } else {
    const edad = calcularEdad(form.fechaNacimiento, hoy)
    if (edad === null) {
      errores.fechaNacimiento = 'La fecha de nacimiento no es una fecha válida'
    } else if (edad < 0) {
      errores.fechaNacimiento =
        'La fecha de nacimiento no puede ser posterior a hoy'
    } else if (form.fechaNacimiento < FECHA_NACIMIENTO_MINIMA) {
      errores.fechaNacimiento =
        'La fecha de nacimiento no puede ser anterior a 1900'
    }
  }

  if (esMenor(form.fechaNacimiento, hoy)) {
    const dniApoderado = form.apoderadoDni.trim()
    if (!dniApoderado) {
      if (!apoderadoDniOpcional) {
        errores.apoderadoDni = 'El DNI del apoderado es obligatorio'
      }
    } else if (!FORMATO_DNI.test(dniApoderado)) {
      errores.apoderadoDni = MENSAJE_FORMATO_DNI
    } else if (dni && dniApoderado === dni) {
      errores.apoderadoDni =
        'El DNI del apoderado debe ser distinto del DNI del lector'
    }
    const apoderado = form.apoderadoNombre.trim()
    if (!apoderado) {
      errores.apoderadoNombre = 'El nombre del apoderado es obligatorio'
    } else if (!NOMBRE_PERSONA.test(apoderado)) {
      errores.apoderadoNombre = `El nombre del apoderado ${MENSAJE_NOMBRE}`
    }
    if (!form.consentimientoApoderado) {
      errores.consentimientoApoderado =
        'El consentimiento firmado del apoderado es obligatorio'
    }
  }
  return errores
}
