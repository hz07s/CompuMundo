import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { reportesApi } from '../features/reportes/reportesApi'
import type { Indicadores } from '../features/reportes/types'
import { guardarArchivo } from '../services/descargas'
import IndicadoresPage from './IndicadoresPage'

vi.mock('../features/reportes/reportesApi')
vi.mock('../services/descargas', async (original) => ({
  ...(await original<typeof import('../services/descargas')>()),
  guardarArchivo: vi.fn(),
  hoyLima: () => '2026-12-09',
}))

const datos: Indicadores = {
  desde: '2026-07-01',
  hasta: '2026-12-09',
  generadoEn: '2026-12-09T15:00:00Z',
  kpis: {
    prestamos: 412,
    lectoresAtendidos: 96,
    devueltos: 398,
    devueltosConAtraso: 41,
    tasaAtraso: 10.3,
    promedioDiasPrestamo: 2.6,
    renovados: 18,
    activosHoy: 7,
    vencidosHoy: 2,
    usoColeccion: 36.4,
  },
  porMes: [
    { mes: '2026-11', prestamos: 84, devueltos: 80, conAtraso: 9 },
    { mes: '2026-12', prestamos: 20, devueltos: 15, conAtraso: 0 },
  ],
  porDiaSemana: [{ dia: 1, prestamos: 92 }],
  obrasMasPedidas: [
    {
      id: 'o-1',
      titulo: 'Código limpio',
      autores: 'Robert C. Martin',
      categoria: 'Ingeniería de software',
      prestamos: 21,
      ejemplares: 2,
    },
  ],
  porCategoriaObra: [{ categoria: 'Bases de datos', prestamos: 57 }],
  porCategoriaLector: [{ categoria: 'ESTUDIANTE', prestamos: 380 }],
  lectoresMasActivos: [
    {
      nombre: 'Ana Quispe',
      dni: '****5678',
      codigo: '20231234',
      categoria: 'ESTUDIANTE',
      prestamos: 9,
      conAtraso: 1,
    },
  ],
}

describe('IndicadoresPage (ADR-022)', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(reportesApi.indicadores).mockResolvedValue(datos)
  })

  it('muestra los indicadores principales, los gráficos y los lectores más activos', async () => {
    render(<IndicadoresPage />)

    const kpis = await screen.findByRole('list', {
      name: 'Indicadores principales',
    })
    expect(within(kpis).getByText('412')).toBeInTheDocument()
    expect(within(kpis).getByText('10.3 %')).toBeInTheDocument()
    expect(within(kpis).getByText('41 de 398 devueltos')).toBeInTheDocument()
    expect(within(kpis).getByText('2 vencidos')).toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: /Préstamos por mes: nov 84, dic 20/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('listitem', { name: /Código limpio: 21/ }),
    ).toBeInTheDocument()
    expect(screen.getByText('****5678')).toBeInTheDocument()
    expect(reportesApi.indicadores).toHaveBeenCalledWith({
      desde: '2026-07-01',
      hasta: '2026-12-09',
    })
  })

  it('cambia de periodo con los atajos y valida las fechas a mano', async () => {
    const user = userEvent.setup()
    render(<IndicadoresPage />)
    await screen.findByRole('list', { name: 'Indicadores principales' })

    await user.click(
      screen.getByRole('button', { name: 'Semestre 2026-A (mar–jul)' }),
    )
    expect(reportesApi.indicadores).toHaveBeenLastCalledWith({
      desde: '2026-03-01',
      hasta: '2026-07-31',
    })
    expect(
      screen.getByRole('button', { name: 'Semestre 2026-A (mar–jul)' }),
    ).toHaveAttribute('aria-pressed', 'true')

    await user.clear(screen.getByLabelText('Desde'))
    await user.type(screen.getByLabelText('Desde'), '2026-08-01')
    await user.clear(screen.getByLabelText('Hasta'))
    await user.type(screen.getByLabelText('Hasta'), '2026-07-01')
    await user.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(screen.getByRole('alert')).toHaveTextContent(
      'La fecha inicial no puede ser posterior a la final',
    )
  })

  it('exporta el periodo a Excel', async () => {
    const blob = new Blob(['x'])
    vi.mocked(reportesApi.indicadoresExcel).mockResolvedValue(blob)
    const user = userEvent.setup()
    render(<IndicadoresPage />)
    await screen.findByRole('list', { name: 'Indicadores principales' })

    await user.click(screen.getByRole('button', { name: 'Exportar a Excel' }))

    expect(guardarArchivo).toHaveBeenCalledWith(
      blob,
      'indicadores-2026-07-01-a-2026-12-09.xlsx',
    )
  })
})
