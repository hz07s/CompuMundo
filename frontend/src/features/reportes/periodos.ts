/** Periodo del tablero: fechas AAAA-MM-DD, ambas incluidas. */
export interface Periodo {
  clave: string
  nombre: string
  desde: string
  hasta: string
}

const pad = (n: number) => String(n).padStart(2, '0')

function inicioDeMes(hoy: string, mesesAtras: number): string {
  const [a, m] = hoy.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 - mesesAtras, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`
}

/**
 * Semestres académicos aproximados (supuesto de ADR-022, docs/decisiones.md):
 * «A» de marzo a julio y «B» de agosto a diciembre; enero y febrero
 * (vacaciones) cuentan con el semestre B anterior.
 */
export function semestreDe(fecha: string): Periodo {
  const [a, m] = fecha.split('-').map(Number)
  if (m >= 3 && m <= 7) {
    return {
      clave: `${a}-A`,
      nombre: `Semestre ${a}-A (mar–jul)`,
      desde: `${a}-03-01`,
      hasta: `${a}-07-31`,
    }
  }
  const anio = m <= 2 ? a - 1 : a
  return {
    clave: `${anio}-B`,
    nombre: `Semestre ${anio}-B (ago–dic)`,
    desde: `${anio}-08-01`,
    hasta: `${anio}-12-31`,
  }
}

/** Periodos rápidos del tablero; el semestre en curso termina hoy. */
export function periodosSugeridos(hoy: string): Periodo[] {
  const actual = semestreDe(hoy)
  const anterior = semestreDe(
    actual.desde.endsWith('-03-01')
      ? `${Number(actual.desde.slice(0, 4)) - 1}-12-01`
      : `${actual.desde.slice(0, 4)}-05-01`,
  )
  const anio = hoy.slice(0, 4)
  return [
    {
      clave: 'ultimos-6',
      nombre: 'Últimos 6 meses',
      desde: inicioDeMes(hoy, 5),
      hasta: hoy,
    },
    { ...actual, hasta: actual.hasta < hoy ? actual.hasta : hoy },
    anterior,
    {
      clave: `anio-${anio}`,
      nombre: `Año ${anio}`,
      desde: `${anio}-01-01`,
      hasta: hoy,
    },
  ]
}

const MESES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
]

/** «2026-09» → «sep» (o «sep 26» si el periodo cruza años). */
export function nombreMes(mes: string, conAnio = false): string {
  const [a, m] = mes.split('-')
  const corto = MESES[Number(m) - 1]
  return conAnio ? `${corto} ${a.slice(2)}` : corto
}

export const DIAS_SEMANA = [
  '',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
]
