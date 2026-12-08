import { guardarArchivo, hoyLima } from '../../services/descargas'
import type { ResultadoImportacion } from './types'

const BOM = String.fromCharCode(0xfeff)

/** Ejemplar a rotular: el código va en el lomo o la contratapa del libro. */
export interface Etiqueta {
  codigo: string
  titulo: string
  volumen: number | null
}

const escapar = (texto: string) =>
  texto.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  )

/** HTML de una hoja A4 con etiquetas de 3 columnas, lista para imprimir o guardar en PDF. */
export function htmlEtiquetas(etiquetas: Etiqueta[]): string {
  const celdas = etiquetas
    .map(
      (e) => `<div class="etiqueta">
  <span class="inst">CEDIS · CompuMundo</span>
  <strong>${escapar(e.codigo)}</strong>
  <span class="titulo">${escapar(e.titulo)}${e.volumen !== null ? ` · Vol. ${e.volumen}` : ''}</span>
</div>`,
    )
    .join('\n')
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Etiquetas CEDIS</title>
<style>
  @page { size: A4; margin: 10mm; }
  body { margin: 0; font-family: system-ui, sans-serif; }
  .hoja { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
  .etiqueta { border: 1px dashed #999; border-radius: 2mm; padding: 3mm; break-inside: avoid;
              display: flex; flex-direction: column; gap: 1mm; min-height: 22mm; }
  .inst { font-size: 7pt; color: #555; text-transform: uppercase; letter-spacing: .05em; }
  strong { font-family: ui-monospace, Consolas, monospace; font-size: 12pt; }
  .titulo { font-size: 8pt; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
  .ayuda { font-size: 10pt; margin-bottom: 4mm; }
  @media print { .ayuda { display: none; } }
</style></head>
<body><p class="ayuda">${etiquetas.length} etiqueta${etiquetas.length === 1 ? '' : 's'}. Use Ctrl+P para imprimir o guardar en PDF; recorte por la línea punteada.</p>
<div class="hoja">${celdas}</div>
<script>window.addEventListener('load', () => window.print())</script>
</body></html>`
}

/** Abre las etiquetas en una pestaña nueva y lanza la impresión. */
export function imprimirEtiquetas(etiquetas: Etiqueta[]): boolean {
  const ventana = window.open('', '_blank')
  if (!ventana) return false
  ventana.document.write(htmlEtiquetas(etiquetas))
  ventana.document.close()
  return true
}

/** Lista de códigos en CSV (Excel en español: punto y coma y BOM). */
export function descargarCodigosCsv(etiquetas: Etiqueta[]): void {
  const campo = (v: string) => `"${v.replace(/"/g, '""')}"`
  const lineas = [
    'Código;Título;Volumen',
    ...etiquetas.map((e) =>
      [campo(e.codigo), campo(e.titulo), e.volumen ?? ''].join(';'),
    ),
  ]
  guardarArchivo(
    new Blob([`${BOM}${lineas.join('\r\n')}\r\n`], {
      type: 'text/csv;charset=utf-8',
    }),
    `codigos-${hoyLima()}.csv`,
  )
}

/** Etiquetas de todo lo importado, en el orden de los códigos. */
export function etiquetasDe(resultado: ResultadoImportacion): Etiqueta[] {
  return resultado.obras
    .flatMap((o) =>
      o.codigos.map((codigo) => ({
        codigo,
        titulo: o.titulo,
        volumen: o.volumen,
      })),
    )
    .sort((a, b) => a.codigo.localeCompare(b.codigo))
}
