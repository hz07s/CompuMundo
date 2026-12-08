import {
  campoDeEncabezado,
  erroresLegibles,
  esFilaVacia,
  leerFila,
  normalizar,
  normalizarFecha,
  separarAutores,
  ubicarEncabezado,
} from './filas-catalogo';
import {
  ArchivoInvalidoError,
  type Celda,
} from '../../common/importacion/lector-archivo';

const ENCABEZADO = [
  'Título',
  'Autores',
  'Categoría',
  'Fecha de publicación',
  'Año de edición',
  'Volumen',
  'Ejemplares',
];
const AHORA = new Date('2026-12-09T15:00:00Z');

async function leer(celdas: Celda[]) {
  const { columnas } = ubicarEncabezado([ENCABEZADO]);
  return leerFila(celdas, columnas, 2, AHORA);
}

describe('Filas del catálogo (ADR-021)', () => {
  describe('encabezado', () => {
    it('acepta los nombres de columna con o sin tildes y otros usuales', () => {
      expect(campoDeEncabezado('TÍTULO')).toBe('titulo');
      expect(campoDeEncabezado('Autor(es)')).toBe('autores');
      expect(campoDeEncabezado('Área')).toBe('categoria');
      expect(campoDeEncabezado('Año de publicación')).toBe('fechaPublicacion');
      expect(campoDeEncabezado('Tomo')).toBe('volumen');
      expect(campoDeEncabezado('N° de ejemplares')).toBe('cantidad');
      expect(campoDeEncabezado('Observaciones')).toBeNull();
    });

    it('encuentra el encabezado aunque haya un título encima', () => {
      const r = ubicarEncabezado([
        ['Inventario del CEDIS 2026'],
        [],
        ['Libro', 'Autor', 'Materia', 'Año de publicación', 'Copias'],
      ]);

      expect(r.filaEncabezado).toBe(2);
      expect(r.columnas.get('cantidad')).toBe(4);
    });

    it('avisa qué columnas obligatorias faltan', () => {
      expect(() =>
        ubicarEncabezado([['Título', 'Autores', 'Ejemplares']]),
      ).toThrow(
        /Faltan columnas obligatorias: Categoría, Fecha de publicación/,
      );
    });

    it('sin encabezado reconocible pide usar la plantilla', () => {
      expect(() =>
        ubicarEncabezado([
          ['a', 'b'],
          ['1', '2'],
        ]),
      ).toThrow(ArchivoInvalidoError);
    });
  });

  describe('fecha de publicación', () => {
    it.each([
      ['2011', '2011-01-01', true],
      ['2011.0', '2011-01-01', true],
      ['04/2011', '2011-04-01', true],
      ['15/04/2011', '2011-04-15', false],
      ['5-4-2011', '2011-04-05', false],
      ['2011-04-15', '2011-04-15', false],
    ])('«%s» se registra como %s', (valor, fecha, completada) => {
      expect(normalizarFecha(valor)).toEqual({ fecha, completada });
    });

    it('una fecha de Excel se toma tal cual', () => {
      expect(normalizarFecha(new Date(Date.UTC(2013, 0, 28)))).toEqual({
        fecha: '2013-01-28',
        completada: false,
      });
    });

    it.each(['31/02/2011', '13/2011', 'abril de 2011', '2011-13-01'])(
      '«%s» no es válida',
      (valor) => {
        expect(normalizarFecha(valor)).toBeNull();
      },
    );
  });

  it('separa autores por punto y coma, barra vertical o salto de línea', () => {
    expect(
      separarAutores(' Raymond  Chang ;Kenneth A. Goldsby| Otro\nMás ;'),
    ).toEqual(['Raymond Chang', 'Kenneth A. Goldsby', 'Otro', 'Más']);
  });

  it('normaliza para comparar sin tildes, mayúsculas ni signos', () => {
    expect(normalizar('  Los Ríos (2.ª ed.) — PROFUNDOS ')).toBe(
      'los rios profundos',
    );
  });

  it('una fila completa es válida y completa lo que falta', async () => {
    const fila = await leer([
      '  Los ríos   profundos ',
      'José María Arguedas',
      'Literatura peruana',
      '2011',
      '',
      '',
      '',
    ]);

    expect(fila.errores).toEqual({});
    expect(fila.datos).toMatchObject({
      titulo: 'Los ríos profundos',
      autores: ['José María Arguedas'],
      fechaPublicacion: '2011-01-01',
      anioEdicion: 2011,
      cantidad: 1,
    });
    expect(fila.datos.volumen).toBeUndefined();
    expect(fila.avisos).toEqual([
      'Fecha de publicación registrada como 01/01/2011',
      'Año de edición tomado del año de publicación',
    ]);
  });

  it('usa las mismas validaciones que el formulario', async () => {
    const fila = await leer(['', '', 'X', 'mañana', 'dos mil', '0', '-1']);

    expect(erroresLegibles(fila.errores)).toEqual(
      expect.arrayContaining([
        'Título: El título es obligatorio',
        'Autores: Indique al menos un autor',
        'Fecha de publicación: La fecha de publicación debe ser un año (2011) o una fecha (15/04/2011)',
        'Año de edición: El año de edición debe ser un número entero',
        'Volumen: El volumen debe ser mayor o igual que 1',
        'Ejemplares: La cantidad debe ser mayor que 0',
      ]),
    );
  });

  it('aplica las reglas de fechas de HU-002', async () => {
    const futura = await leer(['A', 'B', 'C', '2030', '', '', '1']);
    const edicionAnterior = await leer([
      'A',
      'B',
      'C',
      '2015',
      '2010',
      '',
      '1',
    ]);

    expect(erroresLegibles(futura.errores)).toContain(
      'Fecha de publicación: La fecha de publicación no puede ser posterior a hoy',
    );
    expect(erroresLegibles(edicionAnterior.errores)).toContain(
      'Año de edición: El año de edición no puede ser anterior al año de publicación',
    );
  });

  it('reconoce filas vacías', () => {
    expect(esFilaVacia(undefined)).toBe(true);
    expect(esFilaVacia(['', '  '])).toBe(true);
    expect(esFilaVacia(['', 'x'])).toBe(false);
  });
});

describe('Mensajes de una fila con fecha inválida', () => {
  it('no repite errores del año de edición si este se completará con la fecha', async () => {
    const { columnas } = ubicarEncabezado([ENCABEZADO]);
    const fila = await leerFila(
      ['A', 'B', 'C', 'dos mil nueve', '', '', '1'],
      columnas,
      2,
      AHORA,
    );

    expect(erroresLegibles(fila.errores)).toEqual([
      'Fecha de publicación: La fecha de publicación debe ser un año (2011) o una fecha (15/04/2011)',
    ]);
  });
});
