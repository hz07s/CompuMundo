import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { validarObra } from '../features/catalogo/validarObra'
import { lectoresApi } from '../features/lectores/lectoresApi'
import type { LectorRegistrado } from '../features/lectores/types'
import { validarLector } from '../features/lectores/validarLector'
import { prestamosApi } from '../features/prestamos/prestamosApi'
import type { PrestamoListado } from '../features/prestamos/types'
import HistorialPrestamosPage from './HistorialPrestamosPage'
import LectoresPage from './LectoresPage'

vi.mock('../features/lectores/lectoresApi')
vi.mock('../features/prestamos/prestamosApi')

const lector: LectorRegistrado = {
  id: 'l-1',
  dni: '****5678',
  nombres: 'Ana',
  apellidos: 'Quispe',
  categoria: 'ESTUDIANTE',
  fechaNacimiento: '2000-05-10',
  codigo: null,
  escuela: null,
  esMenor: false,
  apoderadoNombre: null,
  apoderadoDni: null,
  consentimientoApoderado: false,
  activo: true,
  creadoEn: '2026-11-05T15:00:00Z',
  actualizadoEn: '2026-11-06T15:00:00Z',
  actualizadoPor: 'biblio',
}

const prestamo: PrestamoListado = {
  id: 'p-1',
  estado: 'VENCIDO',
  fechaPrestamo: '2026-11-02',
  fechaDevolucion: '2026-11-05',
  fechaDevuelto: null,
  diasAtraso: 3,
  justificacion: null,
  ejemplar: { codigo: 'CEDIS-2026-000001', titulo: 'Cálculo' },
  lector: { nombres: 'Ana', apellidos: 'Quispe', dni: '****5678' },
  registradoPor: 'biblio',
}

describe('HU-009 y HU-011 · Lectores', () => {
  beforeEach(() => {
    vi.mocked(lectoresApi.escuelas).mockResolvedValue([])
    vi.mocked(lectoresApi.listar).mockResolvedValue({
      data: [lector],
      total: 1,
      page: 1,
      limit: 10,
    })
  })

  it('HU-009 #1: lista los lectores con el DNI enmascarado y quién los modificó', async () => {
    render(<LectoresPage />)
    const tabla = await screen.findByRole('table')
    expect(within(tabla).getByText('Quispe, Ana')).toBeInTheDocument()
    expect(within(tabla).getByText('****5678')).toBeInTheDocument()
    expect(within(tabla).getByText(/06\/11\/2026 · biblio/)).toBeInTheDocument()
  })

  it('HU-009 #2: buscar envía el texto y la categoría y vuelve a la página 1', async () => {
    const user = userEvent.setup()
    render(<LectoresPage />)
    await screen.findByRole('table')
    await user.type(screen.getByLabelText('Buscar'), '  quispe ')
    await user.selectOptions(
      screen.getByLabelText('Filtrar por categoría'),
      'DOCENTE',
    )
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(lectoresApi.listar).toHaveBeenLastCalledWith({
      q: 'quispe',
      categoria: 'DOCENTE',
      page: 1,
      limit: 10,
    })
  })

  it('HU-009 #3: sin resultados muestra un mensaje que sugiere quitar los filtros', async () => {
    vi.mocked(lectoresApi.listar).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
    })
    const user = userEvent.setup()
    render(<LectoresPage />)
    await user.type(screen.getByLabelText('Buscar'), 'nadie')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(
      await screen.findByText('Ningún lector coincide con la búsqueda'),
    ).toBeInTheDocument()
  })

  it('HU-011 #1: editar envía solo los datos del formulario, sin DNI si no se corrige, y avisa quién lo guardó', async () => {
    vi.mocked(lectoresApi.actualizar).mockResolvedValue({
      ...lector,
      nombres: 'Ana Lucía',
      actualizadoPor: 'biblio2',
    })
    const user = userEvent.setup()
    render(<LectoresPage />)
    await user.click(
      await screen.findByRole('button', { name: 'Editar a Ana Quispe' }),
    )
    expect(
      screen.getByRole('heading', { name: 'Editar lector' }),
    ).toBeInTheDocument()
    const nombres = screen.getByLabelText('Nombres')
    await user.clear(nombres)
    await user.type(nombres, 'Ana Lucía')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(lectoresApi.actualizar).toHaveBeenCalledWith('l-1', {
      nombres: 'Ana Lucía',
      apellidos: 'Quispe',
      categoria: 'ESTUDIANTE',
      fechaNacimiento: '2000-05-10',
    })
    expect(
      await screen.findByText(
        /Datos de Ana Lucía Quispe actualizados por biblio2/,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Registrar lector' }),
    ).toBeInTheDocument()
  })

  it('HU-011 #2: cancelar la edición vuelve al alta sin guardar', async () => {
    const user = userEvent.setup()
    render(<LectoresPage />)
    await user.click(
      await screen.findByRole('button', { name: 'Editar a Ana Quispe' }),
    )
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(lectoresApi.actualizar).not.toHaveBeenCalled()
    expect(
      screen.getByRole('heading', { name: 'Registrar lector' }),
    ).toBeInTheDocument()
  })
})

describe('HU-008 · Historial de préstamos', () => {
  beforeEach(() => {
    vi.mocked(prestamosApi.consultar).mockResolvedValue({
      data: [prestamo],
      total: 1,
      page: 1,
      limit: 15,
    })
  })

  it('HU-008 #1: muestra el préstamo con su estado, atraso y DNI enmascarado', async () => {
    render(<HistorialPrestamosPage />)
    const tabla = await screen.findByRole('table')
    expect(within(tabla).getByText('CEDIS-2026-000001')).toBeInTheDocument()
    expect(within(tabla).getByText('Vencido')).toBeInTheDocument()
    expect(within(tabla).getByText('3 días')).toBeInTheDocument()
    expect(within(tabla).getByText('DNI ****5678')).toBeInTheDocument()
  })

  it('HU-008 #2: filtra por estado y fechas', async () => {
    const user = userEvent.setup()
    render(<HistorialPrestamosPage />)
    await screen.findByRole('table')
    await user.selectOptions(screen.getByLabelText('Estado'), 'DEVUELTO')
    await user.type(screen.getByLabelText('Prestado desde'), '2026-11-01')
    await user.type(screen.getByLabelText('Hasta'), '2026-11-30')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(prestamosApi.consultar).toHaveBeenLastCalledWith({
      estado: 'DEVUELTO',
      q: '',
      desde: '2026-11-01',
      hasta: '2026-11-30',
      page: 1,
      limit: 15,
    })
  })

  it('HU-008 #3: una fecha final anterior a la inicial se señala y no consulta', async () => {
    const user = userEvent.setup()
    render(<HistorialPrestamosPage />)
    await screen.findByRole('table')
    const llamadas = vi.mocked(prestamosApi.consultar).mock.calls.length
    await user.type(screen.getByLabelText('Prestado desde'), '2026-11-30')
    await user.type(screen.getByLabelText('Hasta'), '2026-11-01')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(
      screen.getByText(
        'La fecha final no puede ser anterior a la fecha inicial',
      ),
    ).toBeInTheDocument()
    expect(vi.mocked(prestamosApi.consultar).mock.calls.length).toBe(llamadas)
  })
})

describe('Validaciones del cliente alineadas con la API (D-21 a D-23)', () => {
  const ahora = new Date('2026-12-07T17:00:00Z')
  const obra = {
    titulo: 'T',
    categoria: 'C',
    autores: ['A'],
    fechaPublicacion: '2020-01-01',
    volumen: '',
    anioEdicion: '2020',
    cantidad: '1',
  }

  it('D-21: rechaza publicación futura, edición futura o anterior a la publicación', () => {
    expect(
      validarObra({ ...obra, fechaPublicacion: '2099-01-01' }, ahora),
    ).toHaveProperty('fechaPublicacion')
    expect(validarObra({ ...obra, anioEdicion: '2030' }, ahora)).toHaveProperty(
      'anioEdicion',
      'El año de edición no puede ser posterior a 2026',
    )
    expect(validarObra({ ...obra, anioEdicion: '1999' }, ahora)).toHaveProperty(
      'anioEdicion',
      'El año de edición no puede ser anterior al año de publicación',
    )
    expect(validarObra(obra, ahora)).toEqual({})
  })

  const persona = {
    dni: '12345678',
    nombres: 'María José',
    apellidos: "O'Neill Ñahui",
    categoria: 'ESTUDIANTE',
    fechaNacimiento: '2000-01-01',
    apoderadoDni: '',
    apoderadoNombre: '',
    consentimientoApoderado: false,
  }

  it('D-22: nombres con dígitos y fechas anteriores a 1900 se rechazan', () => {
    expect(validarLector(persona, ahora)).toEqual({})
    expect(
      validarLector(
        {
          ...persona,
          nombres: 'Ana2',
          apellidos: '$$',
          fechaNacimiento: '1850-01-01',
        },
        ahora,
      ),
    ).toEqual({
      nombres: 'El nombre solo admite letras, espacios, apóstrofos y guiones',
      apellidos:
        'El apellido solo admite letras, espacios, apóstrofos y guiones',
      fechaNacimiento: 'La fecha de nacimiento no puede ser anterior a 1900',
    })
  })

  it('D-23: el apoderado no puede tener el DNI del menor', () => {
    expect(
      validarLector(
        {
          ...persona,
          fechaNacimiento: '2015-01-01',
          apoderadoDni: '12345678',
          apoderadoNombre: 'Rosa',
          consentimientoApoderado: true,
        },
        ahora,
      ),
    ).toEqual({
      apoderadoDni: 'El DNI del apoderado debe ser distinto del DNI del lector',
    })
  })

  it('HU-011: en la edición el DNI y el DNI del apoderado ya registrado son opcionales', () => {
    expect(
      validarLector(
        {
          ...persona,
          dni: '',
          fechaNacimiento: '2015-01-01',
          apoderadoNombre: 'Rosa',
          consentimientoApoderado: true,
        },
        ahora,
        { dniOpcional: true, apoderadoDniOpcional: true },
      ),
    ).toEqual({})
  })
})
