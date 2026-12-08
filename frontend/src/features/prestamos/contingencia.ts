import { hoyLima } from '../../services/descargas'
import { formatearFecha } from './types'

/** R-07: días calendario hacia atrás que admite el registro diferido (igual que el backend). */
export const DIAS_REGISTRO_DIFERIDO = 7
export const MIN_MOTIVO_CONTINGENCIA = 10
const FILAS_PLANILLA = 18

export interface RegistroDiferido {
  /** AAAA-MM-DD; vacío o igual a hoy = registro normal. */
  fecha: string
  motivo: string
}

export const SIN_DIFERIR: RegistroDiferido = { fecha: '', motivo: '' }

export function restarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

/** La operación se registra con otra fecha (planilla de contingencia). */
export function esDiferido(r: RegistroDiferido, hoy = hoyLima()): boolean {
  return !!r.fecha && r.fecha !== hoy
}

/** Mismas reglas que el backend; null si está bien. */
export function errorDiferido(
  r: RegistroDiferido,
  hoy = hoyLima(),
): { fecha?: string; motivo?: string } | null {
  if (!esDiferido(r, hoy)) return null
  const errores: { fecha?: string; motivo?: string } = {}
  if (r.fecha > hoy) errores.fecha = 'La fecha no puede ser posterior a hoy'
  else if (r.fecha < restarDias(hoy, DIAS_REGISTRO_DIFERIDO)) {
    errores.fecha = `Solo se admiten los últimos ${DIAS_REGISTRO_DIFERIDO} días`
  }
  if (r.motivo.trim().length < MIN_MOTIVO_CONTINGENCIA) {
    errores.motivo =
      'Explique por qué se registra con otra fecha (p. ej., «Corte de internet, anotado en la planilla»)'
  }
  return Object.keys(errores).length ? errores : null
}

/**
 * Planilla de contingencia (R-07): hoja A4 horizontal para anotar a mano los
 * préstamos y devoluciones cuando no hay internet o el sistema no responde.
 * Al volver la conexión, cada fila se registra con su fecha real.
 */
export function htmlPlanilla(hoy = hoyLima()): string {
  const filas = Array.from(
    { length: FILAS_PLANILLA },
    (_, i) =>
      `<tr><td>${i + 1}</td><td></td><td>P&nbsp;&nbsp;/&nbsp;&nbsp;D</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`,
  ).join('\n')
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Planilla de contingencia CEDIS</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { margin: 0; font-family: system-ui, sans-serif; font-size: 9pt; color: #111; }
  header { display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 3mm; }
  h1 { font-size: 13pt; margin: 0; }
  .inst { font-size: 8pt; color: #444; }
  ol { margin: 0 0 3mm; padding-left: 5mm; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 1px solid #555; padding: 1.5mm; height: 7mm; text-align: left; vertical-align: top; }
  th { background: #eee; font-size: 8pt; }
  td:first-child, th:first-child { width: 7mm; text-align: center; }
  .ayuda { font-size: 10pt; margin-bottom: 4mm; }
  @media print { .ayuda { display: none; } }
</style></head>
<body><p class="ayuda">Use Ctrl+P para imprimir. Tenga siempre algunas copias en el mostrador.</p>
<header>
  <div>
    <div class="inst">Biblioteca CEDIS · CompuMundo</div>
    <h1>Planilla de contingencia de préstamos y devoluciones</h1>
  </div>
  <div>Fecha: ____ / ____ / ________ &nbsp;&nbsp; Bibliotecario: ______________________</div>
</header>
<ol>
  <li>Úsela solo si no hay internet o el sistema no responde. Verifique el DNI o el carné universitario como siempre.</li>
  <li>Préstamo (P): plazo de 3 días hábiles; anote la fecha pactada y entréguela al lector. Devolución (D): anote la fecha real de entrega.</li>
  <li>Al volver la conexión, registre cada fila en CompuMundo con «Registrar con otra fecha» (hasta ${DIAS_REGISTRO_DIFERIDO} días atrás) y el motivo. Archive la planilla firmada.</li>
</ol>
<table>
  <thead><tr>
    <th>N.°</th><th style="width:14mm">Hora</th><th style="width:16mm">P / D</th>
    <th style="width:36mm">Código del ejemplar</th><th>Título (abreviado)</th>
    <th style="width:28mm">DNI o código del lector</th><th>Apellidos y nombres</th>
    <th style="width:24mm">Devolución pactada</th><th style="width:26mm">Firma del lector</th>
    <th style="width:18mm">Registrado en sistema</th>
  </tr></thead>
  <tbody>${filas}</tbody>
</table>
<p class="inst">Impresa el ${formatearFecha(hoy)}. P = préstamo, D = devolución.</p>
<script>window.addEventListener('load', () => window.print())</script>
</body></html>`
}

/** Abre la planilla en una pestaña nueva y lanza la impresión. */
export function imprimirPlanilla(): boolean {
  const ventana = window.open('', '_blank')
  if (!ventana) return false
  ventana.document.write(htmlPlanilla())
  ventana.document.close()
  return true
}
