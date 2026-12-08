import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, AxiosHeaders } from 'axios'
import { vi } from 'vitest'
import CatalogoPage from '../../pages/CatalogoPage'
import { guardarArchivo } from '../../services/descargas'
import { htmlEtiquetas, etiquetasDe } from './etiquetas'
import { obrasApi } from './obrasApi'
import type { ObraDetalle } from './types'

vi.mock('./obrasApi')
vi.mock('../../services/descargas', async (original) => ({
  ...(await original<typeof import('../../services/descargas')>()),
  guardarArchivo: vi.fn(),
}))

const obra: ObraDetalle = {
  id: 'o-1',
  titulo: 'Los ríos profundos',
  categoria: 'Literatura peruana',
  autores: ['José María Arguedas'],
  fechaPublicacion: '2011-04-15',
  volumen: null,
  anioEdicion: 2011,
  totalEjemplares: 2,
  disponibilidad: 1,
  creadoEn: '2026-03-02T13:00:00Z',
  ejemplares: [
    { id: 'e-1', codigo: 'CEDIS-2026-000001', estado: 'DISPONIBLE' },
    { id: 'e-2', codigo: 'CEDIS-2026-000002', estado: 'PRESTADO' },
  ],
}

describe('Catálogo: búsqueda y ficha de la obra', () => {
  beforeEach(() => {
    vi.mocked(obrasApi.listar).mockResolvedValue({
      data: [obra],
      total: 1,
      page: 1,
      limit: 10,
    })
    vi.mocked(obrasApi.categorias).mockResolvedValue(['Literatura peruana'])
    vi.mocked(obrasApi.detalle).mockResolvedValue(obra)
  })

  async function abrirFicha() {
    const user = userEvent.setup()
    render(<CatalogoPage />)
    await user.click(
      await screen.findByRole('button', {
        name: 'Ejemplares de Los ríos profundos',
      }),
    )
    await screen.findByText('CEDIS-2026-000001')
    return user
  }

  it('busca mientras se escribe y filtra por categoría', async () => {
    const user = userEvent.setup()
    render(<CatalogoPage />)

    await user.type(screen.getByLabelText('Buscar'), 'arguedas')
    await vi.waitFor(() =>
      expect(obrasApi.listar).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'arguedas', page: 1 }),
      ),
    )
    await user.selectOptions(
      await screen.findByLabelText('Filtrar por categoría'),
      'Literatura peruana',
    )
    expect(obrasApi.listar).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoria: 'Literatura peruana' }),
    )
  })

  it('muestra los ejemplares con su estado y solo deja dar de baja los disponibles', async () => {
    await abrirFicha()

    expect(screen.getByText('Prestado')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Dar de baja CEDIS-2026-000001' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Dar de baja CEDIS-2026-000002' }),
    ).not.toBeInTheDocument()
  })

  it('da de baja un ejemplar después de confirmar', async () => {
    vi.mocked(obrasApi.darDeBajaEjemplar).mockResolvedValue({
      ...obra,
      ejemplares: [obra.ejemplares[1]],
    })
    const user = await abrirFicha()

    await user.click(
      screen.getByRole('button', { name: 'Dar de baja CEDIS-2026-000001' }),
    )
    expect(obrasApi.darDeBajaEjemplar).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Sí, dar de baja' }))

    expect(obrasApi.darDeBajaEjemplar).toHaveBeenCalledWith('o-1', 'e-1')
    expect(
      await screen.findByText(
        'El ejemplar CEDIS-2026-000001 quedó dado de baja',
      ),
    ).toBeInTheDocument()
  })

  it('agrega ejemplares y muestra los códigos nuevos', async () => {
    vi.mocked(obrasApi.agregarEjemplares).mockResolvedValue({
      ...obra,
      ejemplares: [
        ...obra.ejemplares,
        { id: 'e-3', codigo: 'CEDIS-2026-000150', estado: 'DISPONIBLE' },
      ],
    })
    const user = await abrirFicha()

    await user.click(screen.getByRole('button', { name: 'Agregar' }))

    expect(obrasApi.agregarEjemplares).toHaveBeenCalledWith('o-1', 1)
    expect(
      await screen.findByText('Se agregaron 1 ejemplar: CEDIS-2026-000150'),
    ).toBeInTheDocument()
  })

  it('valida la cantidad antes de enviar', async () => {
    const user = await abrirFicha()
    const cantidad = screen.getByLabelText('Agregar ejemplares')

    await user.clear(cantidad)
    await user.type(cantidad, '0')
    await user.click(screen.getByRole('button', { name: 'Agregar' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Indique una cantidad entre 1 y 500',
    )
    expect(obrasApi.agregarEjemplares).not.toHaveBeenCalled()
  })

  it('corrige los datos de la obra', async () => {
    vi.mocked(obrasApi.actualizar).mockResolvedValue({
      ...obra,
      titulo: 'Los ríos profundos (edición escolar)',
    })
    const user = await abrirFicha()

    await user.click(screen.getByRole('button', { name: 'Corregir datos' }))
    const titulo = screen.getByLabelText('Título', {
      selector: '#editar-titulo',
    })
    await user.clear(titulo)
    await user.type(titulo, 'Los ríos profundos (edición escolar)')
    await user.type(
      screen.getByLabelText('Volumen (opcional)', {
        selector: '#editar-volumen',
      }),
      '1',
    )
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(obrasApi.actualizar).toHaveBeenCalledWith('o-1', {
      titulo: 'Los ríos profundos (edición escolar)',
      categoria: 'Literatura peruana',
      autores: ['José María Arguedas'],
      fechaPublicacion: '2011-04-15',
      anioEdicion: 2011,
      volumen: 1,
    })
    expect(
      await screen.findByText('Datos de la obra actualizados'),
    ).toBeInTheDocument()
  })

  it('no envía una corrección con datos inválidos', async () => {
    const user = await abrirFicha()

    await user.click(screen.getByRole('button', { name: 'Corregir datos' }))
    await user.clear(
      screen.getByLabelText('Título', { selector: '#editar-titulo' }),
    )
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(screen.getByText('El título es obligatorio')).toBeInTheDocument()
    expect(obrasApi.actualizar).not.toHaveBeenCalled()
  })

  it('muestra el conflicto del servidor', async () => {
    vi.mocked(obrasApi.darDeBajaEjemplar).mockRejectedValue(
      new AxiosError('409', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          statusCode: 409,
          message: 'El ejemplar CEDIS-2026-000001 está prestado',
        },
      }),
    )
    const user = await abrirFicha()

    await user.click(
      screen.getByRole('button', { name: 'Dar de baja CEDIS-2026-000001' }),
    )
    await user.click(screen.getByRole('button', { name: 'Sí, dar de baja' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('está prestado')
  })

  it('exporta el catálogo a Excel', async () => {
    vi.mocked(obrasApi.exportar).mockResolvedValue(new Blob(['x']))
    const user = userEvent.setup()
    render(<CatalogoPage />)

    await user.click(
      screen.getByRole('button', { name: 'Exportar catálogo a Excel' }),
    )

    expect(guardarArchivo).toHaveBeenCalledWith(
      expect.any(Blob),
      expect.stringMatching(/^catalogo-\d{4}-\d{2}-\d{2}\.xlsx$/),
    )
  })

  it('cambia a la importación desde archivo', async () => {
    const user = userEvent.setup()
    render(<CatalogoPage />)

    await user.click(
      screen.getByRole('tab', { name: 'Importar desde archivo' }),
    )

    expect(
      screen.getByRole('heading', { name: 'Importar desde Excel o CSV' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Registrar obra' })).toBeNull()
  })
})

describe('Etiquetas', () => {
  it('escapan el HTML del título y muestran el volumen', () => {
    const html = htmlEtiquetas([
      { codigo: 'CEDIS-2026-000001', titulo: '<b>Álgebra</b>', volumen: 2 },
    ])

    expect(html).toContain('&lt;b&gt;Álgebra&lt;/b&gt; · Vol. 2')
    expect(html).toContain('1 etiqueta.')
  })

  it('ordenan lo importado por código', () => {
    expect(
      etiquetasDe({
        resumen: {} as never,
        obras: [
          {
            obraId: 'b',
            titulo: 'B',
            volumen: null,
            existente: false,
            codigos: ['CEDIS-2026-000002'],
          },
          {
            obraId: 'a',
            titulo: 'A',
            volumen: null,
            existente: true,
            codigos: ['CEDIS-2026-000001'],
          },
        ],
      }).map((e) => e.titulo),
    ).toEqual(['A', 'B'])
  })
})
