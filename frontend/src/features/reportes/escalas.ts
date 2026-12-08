const numero = new Intl.NumberFormat('es-PE')

/** Número con separador de miles peruano. */
export const formatearNumero = (n: number) => numero.format(n)

/** Ticks redondos (1, 2, 5 × 10^n) desde 0 hasta cubrir el máximo. */
export function ticksDe(maximo: number, cantidad = 4): number[] {
  if (maximo <= 0) return [0, 1]
  const bruto = maximo / cantidad
  const potencia = 10 ** Math.floor(Math.log10(bruto))
  const paso =
    [1, 2, 2.5, 5, 10].map((m) => m * potencia).find((p) => p >= bruto) ?? bruto
  const ticks: number[] = []
  for (let t = 0; t < maximo + paso; t += paso) {
    ticks.push(Math.round(t * 1000) / 1000)
    if (t >= maximo) break
  }
  return ticks
}
