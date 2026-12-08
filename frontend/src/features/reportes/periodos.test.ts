import { describe, expect, it } from 'vitest'
import { ticksDe } from './escalas'
import { nombreMes, periodosSugeridos, semestreDe } from './periodos'

describe('periodos e indicadores (ADR-022)', () => {
  it('ubica la fecha en su semestre académico', () => {
    expect(semestreDe('2026-12-09')).toMatchObject({
      clave: '2026-B',
      desde: '2026-08-01',
      hasta: '2026-12-31',
    })
    expect(semestreDe('2027-02-10').clave).toBe('2026-B')
    expect(semestreDe('2026-04-15')).toMatchObject({
      clave: '2026-A',
      desde: '2026-03-01',
      hasta: '2026-07-31',
    })
  })

  it('sugiere últimos 6 meses, semestre en curso (hasta hoy), anterior y año', () => {
    expect(
      periodosSugeridos('2026-12-09').map((p) => [p.nombre, p.desde, p.hasta]),
    ).toEqual([
      ['Últimos 6 meses', '2026-07-01', '2026-12-09'],
      ['Semestre 2026-B (ago–dic)', '2026-08-01', '2026-12-09'],
      ['Semestre 2026-A (mar–jul)', '2026-03-01', '2026-07-31'],
      ['Año 2026', '2026-01-01', '2026-12-09'],
    ])
    expect(periodosSugeridos('2026-04-01')[2].clave).toBe('2025-B')
  })

  it('nombra el mes y calcula ticks redondos', () => {
    expect(nombreMes('2026-09')).toBe('sep')
    expect(nombreMes('2027-01', true)).toBe('ene 27')
    expect(ticksDe(87)).toEqual([0, 25, 50, 75, 100])
    expect(ticksDe(0)).toEqual([0, 1])
    expect(ticksDe(7)).toEqual([0, 2, 4, 6, 8])
  })
})
