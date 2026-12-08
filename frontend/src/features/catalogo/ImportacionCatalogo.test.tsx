import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { vi } from 'vitest'
import { guardarArchivo } from '../../services/descargas'
import ImportacionCatalogo from './ImportacionCatalogo'
import { imprimirEtiquetas } from './etiquetas'
import { obrasApi } from './obrasApi'
import type { VistaPreviaImportacion } from './types'

vi.mock('./obrasApi')
vi.mock('./etiquetas', async (original) => ({
  ...(await original<typeof import('./etiquetas')>()),
  imprimirEtiquetas: vi.fn(() => true),
  descargarCodigosCsv: vi.fn(),
}))
vi.mock('../../services/descargas', async (original) => ({
  ...(await original<typeof import('../../services/descargas')>()),
  guardarArchivo: vi.fn(),
}))

const vista: VistaPreviaImportacion = {
  resumen: {
    filas: 3,
    filasValidas: 2,
    filasConError: 1,
    obrasNuevas: 1,
    obrasExistentes: 1,
    ejemplares: 5,
  },
  filas: [
    {
      fila: 2,
      accion: 'NUEVA',
      titulo: 'Química',
      autores: ['Raymond Chang', 'Kenneth A. Goldsby'],
      categoria: 'Ciencia y tecnología',
      fechaPublicacion: '2013-01-01',
      anioEdicion: 2013,
      volumen: null,
      cantidad: 2,
      errores: [],
      avisos: ['Fecha de publicación registrada como 01/01/2013'],
    },
    {
      fila: 3,
      accion: 'EXISTENTE',
      titulo: 'Los ríos profundos',
      autores: ['José María Arguedas'],
      categoria: 'Literatura peruana',
      fechaPublicacion: '2011-01-01',
      anioEdicion: 2011,
      volumen: null,
      cantidad: 3,
      errores: [],
      avisos: [],
    },
    {
      fila: 4,
      accion: 'ERROR',
      titulo: '',
      autores: ['Anónimo'],
      categoria: 'X',
      fechaPublicacion: '',
      anioEdicion: null,
      volumen: null,
      cantidad: 1,
      errores: ['Título: El título es obligatorio'],
      avisos: [],
    },
  ],
}

const archivo = (nombre = 'catalogo.xlsx', bytes = 10) =>
  new File(['x'.repeat(bytes)], nombre)

describe('ImportacionCatalogo (ADR-021)', () => {
  const onImportado = vi.fn()

  beforeEach(() => {
    vi.mocked(obrasApi.vistaPrevia).mockResolvedValue(vista)
    vi.mocked(obrasApi.importar).mockResolvedValue({
      resumen: vista.resumen,
      obras: [
        {
          obraId: 'o-2',
          titulo: 'Química',
          volumen: null,
          existente: false,
          codigos: ['CEDIS-2026-000004', 'CEDIS-2026-000005'],
        },
        {
          obraId: 'o-1',
          titulo: 'Los ríos profundos',
          volumen: null,
          existente: true,
          codigos: [
            'CEDIS-2026-000001',
            'CEDIS-2026-000002',
            'CEDIS-2026-000003',
          ],
        },
      ],
    })
  })

  async function subir(f = archivo()) {
    const user = userEvent.setup({ applyAccept: false })
    render(<ImportacionCatalogo onImportado={onImportado} />)
    await user.upload(screen.getByLabelText(/Arrastre el archivo aquí/), f)
    return user
  }

  it('descarga la plantilla en Excel o CSV', async () => {
    const user = userEvent.setup()
    vi.mocked(obrasApi.plantilla).mockResolvedValue(new Blob(['x']))
    render(<ImportacionCatalogo onImportado={onImportado} />)

    await user.click(screen.getByRole('button', { name: 'CSV' }))

    expect(obrasApi.plantilla).toHaveBeenCalledWith('csv')
    expect(guardarArchivo).toHaveBeenCalledWith(
      expect.any(Blob),
      'plantilla-catalogo.csv',
    )
  })

  it('muestra la vista previa con el resumen y, primero, las filas con error', async () => {
    const user = await subir()

    const resumen = await screen.findByRole('list', {
      name: 'Resumen de la vista previa',
    })
    expect(
      within(resumen).getByText('Ejemplares a crear').nextSibling,
    ).toHaveTextContent('5')
    expect(
      screen.getByText('Título: El título es obligatorio'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Química')).not.toBeInTheDocument()
    expect(obrasApi.importar).not.toHaveBeenCalled()

    await user.click(screen.getByLabelText('Ver solo las filas con error'))
    expect(screen.getByText('Química')).toBeInTheDocument()
    expect(screen.getByText('Ya existe: suma ejemplares')).toBeInTheDocument()
    expect(
      screen.getByText('Fecha de publicación registrada como 01/01/2013'),
    ).toBeInTheDocument()
  })

  it('importa las filas válidas y ofrece imprimir las etiquetas en orden', async () => {
    const user = await subir()

    await user.click(
      await screen.findByRole('button', {
        name: 'Importar 2 filas (5 ejemplares)',
      }),
    )

    const resultado = await screen.findByRole('status', {
      name: 'Importación terminada',
    })
    expect(resultado).toHaveTextContent('1 obra nueva')
    expect(resultado).toHaveTextContent('1 obra existente')
    expect(resultado).toHaveTextContent(
      'del CEDIS-2026-000001 al CEDIS-2026-000005',
    )
    expect(resultado).toHaveTextContent('1 fila no se importó')
    expect(onImportado).toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Imprimir etiquetas' }))
    expect(
      vi.mocked(imprimirEtiquetas).mock.calls[0][0].map((e) => e.codigo),
    ).toEqual([
      'CEDIS-2026-000001',
      'CEDIS-2026-000002',
      'CEDIS-2026-000003',
      'CEDIS-2026-000004',
      'CEDIS-2026-000005',
    ])

    await user.click(
      screen.getByRole('button', { name: 'Importar otro archivo' }),
    )
    expect(
      screen.getByLabelText(/Arrastre el archivo aquí/),
    ).toBeInTheDocument()
  })

  it('sin filas válidas no deja importar', async () => {
    vi.mocked(obrasApi.vistaPrevia).mockResolvedValue({
      resumen: { ...vista.resumen, filasValidas: 0, filasConError: 3 },
      filas: vista.filas,
    })
    await subir()

    expect(
      await screen.findByText(/Ninguna fila se puede importar/),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /^Importar 0 filas/ }),
    ).toBeDisabled()
  })

  it.each([
    [archivo('catalogo.pdf'), 'Elija un archivo de Excel (.xlsx) o CSV (.csv)'],
    [archivo('grande.csv', 5 * 1024 * 1024 + 1), 'El archivo supera 5 MB'],
  ])('rechaza %s antes de enviarlo', async (f, mensaje) => {
    await subir(f)

    expect(screen.getByRole('alert')).toHaveTextContent(mensaje)
    expect(obrasApi.vistaPrevia).not.toHaveBeenCalled()
  })

  it('muestra el error del servidor (p. ej., faltan columnas)', async () => {
    vi.mocked(obrasApi.vistaPrevia).mockRejectedValue(
      new AxiosError('400', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          statusCode: 400,
          message: 'Faltan columnas obligatorias: Categoría',
        },
      }),
    )
    await subir()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Faltan columnas obligatorias: Categoría',
    )
  })
})
