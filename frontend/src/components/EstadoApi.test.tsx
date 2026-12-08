import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import EstadoApi, { ESPERA_REINTENTO_MS, INTENTOS_API } from './EstadoApi'
import { getHealth } from '../services/healthService'

vi.mock('../services/healthService')

describe('EstadoApi', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.mocked(getHealth).mockReset()
  })

  it('muestra la API conectada cuando /health responde ok', async () => {
    vi.mocked(getHealth).mockResolvedValue({ status: 'ok' })

    render(<EstadoApi />)

    expect(await screen.findByText('conectada')).toBeInTheDocument()
  })

  it('si la API está despertando, avisa y reintenta hasta conectar', async () => {
    vi.useFakeTimers()
    vi.mocked(getHealth)
      .mockRejectedValueOnce(new Error('Network Error'))
      .mockResolvedValueOnce({ status: 'ok' })

    render(<EstadoApi />)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByText('iniciando')).toBeInTheDocument()
    expect(screen.getByText(/puede tardar hasta un minuto/)).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(ESPERA_REINTENTO_MS))
    expect(screen.getByText('conectada')).toBeInTheDocument()
    expect(getHealth).toHaveBeenCalledTimes(2)
  })

  it('tras agotar los reintentos muestra sin conexión y permite reintentar', async () => {
    vi.useFakeTimers()
    vi.mocked(getHealth).mockRejectedValue(new Error('Network Error'))

    render(<EstadoApi />)
    await act(() =>
      vi.advanceTimersByTimeAsync(ESPERA_REINTENTO_MS * INTENTOS_API),
    )
    expect(screen.getByText('sin conexión')).toBeInTheDocument()
    expect(getHealth).toHaveBeenCalledTimes(INTENTOS_API)

    vi.useRealTimers()
    vi.mocked(getHealth).mockResolvedValue({ status: 'ok' })
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('conectada')).toBeInTheDocument()
  })
})
