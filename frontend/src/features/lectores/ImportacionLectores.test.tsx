import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { guardarArchivo } from '../../services/descargas'
import ImportacionLectores from './ImportacionLectores'
import { lectoresApi } from './lectoresApi'
import type { VistaPreviaLectores } from './types'

vi.mock('./lectoresApi')
vi.mock('../../services/descargas', async (original) => ({
  ...(await original<typeof import('../../services/descargas')>()),
  guardarArchivo: vi.fn(),
}))

const vista: VistaPreviaLectores = {
  resumen: { filas: 3, nuevos: 1, existentes: 1, filasConError: 1 },
  filas: [
    {
      fila: 2,
      accion: 'NUEVO',
      dni: '****5678',
      apellidos: 'Quispe Mamani',
      nombres: 'Ana Lucía',
      categoria: 'ESTUDIANTE',
      codigo: '20231234',
      escuela: 'Ingeniería de Sistemas',
      esMenor: false,
      errores: [],
      avisos: ['DNI completado como 06125678'],
    },
    {
      fila: 3,
      accion: 'EXISTENTE',
      dni: '****0001',
      apellidos: 'Zegarra',
      nombres: 'Jorge',
      categoria: 'DOCENTE',
      codigo: null,
      escuela: null,
      esMenor: false,
      errores: [],
      avisos: ['Ya está registrado: se omite sin cambios'],
    },
    {
      fila: 4,
      accion: 'ERROR',
      dni: '****9999',
      apellidos: 'Ríos',
      nombres: 'Luz',
      categoria: null,
      codigo: null,
      escuela: null,
      esMenor: true,
      errores: ['Categoría: «Invitado» no es una categoría válida'],
      avisos: [],
    },
  ],
}

const archivo = () =>
  new File(['DNI;Apellidos'], 'nomina.xlsx', {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })

describe('ImportacionLectores (ADR-022)', () => {
  beforeEach(() => vi.resetAllMocks())

  it('muestra la vista previa, filtra errores y registra solo los nuevos', async () => {
    vi.mocked(lectoresApi.vistaPrevia).mockResolvedValue(vista)
    vi.mocked(lectoresApi.importar).mockResolvedValue({
      resumen: vista.resumen,
      registrados: 1,
    })
    const onImportado = vi.fn()
    const user = userEvent.setup()
    const { container } = render(
      <ImportacionLectores onImportado={onImportado} />,
    )

    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      archivo(),
    )

    // Con errores, arranca mostrando solo las filas con error.
    expect(await screen.findByText(/no es una categoría válida/)).toBeVisible()
    expect(screen.queryByText('Quispe Mamani, Ana Lucía')).toBeNull()
    await user.click(screen.getByLabelText('Ver solo las filas con error'))
    expect(screen.getByText('Quispe Mamani, Ana Lucía')).toBeInTheDocument()
    expect(screen.getByText('Ya registrado')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Registrar 1 lector' }))

    expect(lectoresApi.importar).toHaveBeenCalledOnce()
    expect(onImportado).toHaveBeenCalled()
    expect(
      await screen.findByRole('status', { name: 'Importación terminada' }),
    ).toHaveTextContent(
      'Se registraron 1 lector nuevo; 1 ya estaba registrado y se omitió.',
    )
  })

  it('rechaza un archivo que no es Excel ni CSV sin enviarlo', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const { container } = render(<ImportacionLectores onImportado={vi.fn()} />)

    await user.upload(
      container.querySelector('input[type="file"]') as HTMLInputElement,
      new File(['x'], 'nomina.pdf', { type: 'application/pdf' }),
    )

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Elija un archivo de Excel (.xlsx) o CSV (.csv)',
    )
    expect(lectoresApi.vistaPrevia).not.toHaveBeenCalled()
  })

  it('descarga la plantilla', async () => {
    const blob = new Blob(['x'])
    vi.mocked(lectoresApi.plantilla).mockResolvedValue(blob)
    const user = userEvent.setup()
    render(<ImportacionLectores onImportado={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Excel (.xlsx)' }))

    expect(guardarArchivo).toHaveBeenCalledWith(blob, 'plantilla-lectores.xlsx')
  })
})
