import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { catalogoPublicoApi } from '../features/publico/catalogoPublicoApi'
import type { CatalogoPublico } from '../features/publico/catalogoPublicoApi'
import { renderConRutas } from '../test/renderConRutas'

vi.mock('../features/publico/catalogoPublicoApi')

const resultado: CatalogoPublico = {
  data: [
    {
      id: 'o-1',
      titulo: 'Introducción a los algoritmos',
      autores: ['Thomas H. Cormen', 'Charles E. Leiserson'],
      categoria: 'Algoritmos y estructuras de datos',
      anioEdicion: 2022,
      volumen: null,
      ejemplares: 4,
      disponibles: 1,
      proximaDevolucion: null,
    },
    {
      id: 'o-2',
      titulo: 'Física universitaria',
      autores: ['Hugh D. Young'],
      categoria: 'Física',
      anioEdicion: 2013,
      volumen: 2,
      ejemplares: 3,
      disponibles: 0,
      proximaDevolucion: '2026-12-14',
    },
  ],
  total: 2,
  page: 1,
  limit: 20,
}

describe('CatalogoPublicoPage (ADR-023)', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(catalogoPublicoApi.buscar).mockResolvedValue(resultado)
    vi.mocked(catalogoPublicoApi.categorias).mockResolvedValue([
      'Física',
      'Algoritmos y estructuras de datos',
    ])
  })

  it('se abre sin sesión y muestra la disponibilidad de cada obra', async () => {
    const { rutaActual } = renderConRutas('/consulta')

    const lista = await screen.findByRole('list')
    expect(rutaActual()).toBe('/consulta')
    const [primera, segunda] = within(lista).getAllByRole('listitem')
    expect(primera).toHaveTextContent('Introducción a los algoritmos')
    expect(primera).toHaveTextContent('Disponible')
    expect(primera).toHaveTextContent('1 de 4 ejemplares')
    expect(segunda).toHaveTextContent('Física universitaria · Vol. 2')
    expect(segunda).toHaveTextContent('Prestado')
    expect(segunda).toHaveTextContent('Se espera que vuelva el 14/12/2026')
    expect(
      screen.getByRole('link', { name: 'Acceso del personal' }),
    ).toHaveAttribute('href', '/login')
  })

  it('busca al escribir y filtra por categoría y disponibilidad', async () => {
    const user = userEvent.setup()
    renderConRutas('/consulta')
    await screen.findByRole('list')

    await user.type(screen.getByLabelText('Buscar'), 'cormen')
    await waitFor(() =>
      expect(catalogoPublicoApi.buscar).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'cormen', page: 1 }),
      ),
    )

    await user.selectOptions(screen.getByLabelText('Categoría'), 'Física')
    await user.click(screen.getByLabelText('Solo disponibles ahora'))
    await waitFor(() =>
      expect(catalogoPublicoApi.buscar).toHaveBeenLastCalledWith({
        q: 'cormen',
        categoria: 'Física',
        disponibles: true,
        page: 1,
        limit: 20,
      }),
    )
  })

  it('toma la búsqueda de la dirección y avisa si no hay resultados', async () => {
    vi.mocked(catalogoPublicoApi.buscar).mockResolvedValue({
      data: [],
      total: 0,
      page: 1,
      limit: 20,
    })
    renderConRutas('/consulta?q=cobol')

    expect(
      await screen.findByText(/Ningún libro coincide con la búsqueda/),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Buscar')).toHaveValue('cobol')
    expect(catalogoPublicoApi.buscar).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'cobol' }),
    )
  })

  it('el login enlaza al catálogo público', async () => {
    renderConRutas('/login')
    expect(
      await screen.findByRole('link', { name: 'Consulte el catálogo' }),
    ).toHaveAttribute('href', '/consulta')
  })
})
