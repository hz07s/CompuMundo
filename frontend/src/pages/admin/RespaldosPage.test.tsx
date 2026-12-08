import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { guardarArchivo, obtenerArchivo } from '../../services/descargas'
import RespaldosPage from './RespaldosPage'

vi.mock('../../services/descargas', async (original) => ({
  ...(await original<typeof import('../../services/descargas')>()),
  guardarArchivo: vi.fn(),
  obtenerArchivo: vi.fn(),
}))

describe('RespaldosPage (ADR-021)', () => {
  it('descarga el respaldo completo y avisa que tiene datos personales', async () => {
    vi.mocked(obtenerArchivo).mockResolvedValue(new Blob(['x']))
    const user = userEvent.setup()
    render(<RespaldosPage />)

    expect(screen.getByText(/Ley 29733/)).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', { name: 'Descargar respaldo completo' }),
    )

    expect(obtenerArchivo).toHaveBeenCalledWith('/respaldos/completo.xlsx')
    expect(guardarArchivo).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.stringMatching(/^respaldo-cedis-\d{4}-\d{2}-\d{2}\.xlsx$/),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Respaldo descargado',
    )
  })

  it('muestra el error si la descarga falla', async () => {
    vi.mocked(obtenerArchivo).mockRejectedValue(new Error('red'))
    const user = userEvent.setup()
    render(<RespaldosPage />)

    await user.click(
      screen.getByRole('button', { name: 'Descargar respaldo completo' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ocurrió un error inesperado',
    )
  })
})
