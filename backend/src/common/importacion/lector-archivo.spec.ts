import ExcelJS from 'exceljs';
import {
  ArchivoInvalidoError,
  decodificarTexto,
  detectarDelimitador,
  esXlsx,
  leerArchivo,
  leerCsv,
} from './lector-archivo';
import {
  generarPlantillaCsv,
  generarPlantillaXlsx,
} from '../../catalogo/importacion/plantilla';

describe('Lector de archivos del catálogo (ADR-021)', () => {
  describe('CSV', () => {
    it('detecta coma, punto y coma o tabulación por la primera línea', () => {
      expect(detectarDelimitador('a,b,c\n1;2')).toBe(',');
      expect(detectarDelimitador('Título;Autores;Categoría')).toBe(';');
      expect(detectarDelimitador('a\tb\tc')).toBe('\t');
      expect(detectarDelimitador('"a;b",c,d')).toBe(',');
      expect(detectarDelimitador('solo')).toBe(',');
    });

    it('respeta comillas, comillas escapadas y saltos de línea dentro de un campo', () => {
      const texto =
        'Título;Autores\r\n"Química";"Chang; Goldsby"\r\n"El ""Quijote""";"Cervantes\nSaavedra"\n';

      expect(leerCsv(texto)).toEqual([
        ['Título', 'Autores'],
        ['Química', 'Chang; Goldsby'],
        ['El "Quijote"', 'Cervantes\nSaavedra'],
      ]);
    });

    it('lee la última fila aunque no termine en salto de línea', () => {
      expect(leerCsv('a,b\n1,2')).toEqual([
        ['a', 'b'],
        ['1', '2'],
      ]);
    });

    it('lee UTF-8 con BOM y también el ANSI que guarda Excel en Windows', () => {
      const utf8 = Buffer.from('﻿Título;Año', 'utf8');
      const ansi = Buffer.from([0x54, 0xed, 0x74, 0x75, 0x6c, 0x6f]); // "Título" en Windows-1252

      expect(decodificarTexto(utf8)).toBe('Título;Año');
      expect(decodificarTexto(ansi)).toBe('Título');
    });

    it('rechaza un archivo binario que no es hoja de cálculo', async () => {
      await expect(
        leerArchivo(Buffer.from([0x25, 0x50, 0x44, 0x46, 0x00, 0x01])),
      ).rejects.toBeInstanceOf(ArchivoInvalidoError);
    });
  });

  describe('Excel', () => {
    it('reconoce un .xlsx por su contenido', async () => {
      const xlsx = await generarPlantillaXlsx([]);

      expect(esXlsx(xlsx)).toBe(true);
      expect(esXlsx(generarPlantillaCsv())).toBe(false);
    });

    it('lee texto enriquecido, fórmulas, fechas y celdas vacías', async () => {
      const libro = new ExcelJS.Workbook();
      const hoja = libro.addWorksheet('Datos');
      hoja.addRow(['Título', 'Fecha', 'Ejemplares']);
      hoja.getCell('A2').value = {
        richText: [{ text: 'Los ríos ' }, { text: 'profundos' }],
      };
      hoja.getCell('B2').value = new Date(Date.UTC(2011, 3, 15));
      hoja.getCell('C2').value = { formula: '1+1', result: 2 };
      hoja.getCell('A4').value = {
        text: 'Enlace',
        hyperlink: 'https://example.com',
      };
      const buffer = Buffer.from(await libro.xlsx.writeBuffer());

      const tabla = await leerArchivo(buffer);

      expect(tabla[1]).toEqual([
        'Los ríos profundos',
        new Date(Date.UTC(2011, 3, 15)),
        '2',
      ]);
      expect(tabla[2]).toEqual(['', '', '']);
      expect(tabla[3][0]).toBe('Enlace');
    });

    it('un ZIP que no es un libro de Excel da un mensaje claro', async () => {
      const zipFalso = Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4]);

      await expect(leerArchivo(zipFalso)).rejects.toThrow(
        /No se pudo leer el archivo de Excel/,
      );
    });

    it('la plantilla trae el encabezado, instrucciones y la lista de categorías', async () => {
      const libro = new ExcelJS.Workbook();
      await libro.xlsx.load(
        (await generarPlantillaXlsx([
          'Matemática',
          'Informática',
        ])) as unknown as ArrayBuffer,
      );

      const catalogo = libro.getWorksheet('Catálogo')!;
      expect(catalogo.getRow(1).values).toEqual([
        undefined,
        'Título',
        'Autores',
        'Categoría',
        'Fecha de publicación',
        'Año de edición',
        'Volumen',
        'Ejemplares',
      ]);
      expect(catalogo.getCell('C2').dataValidation).toMatchObject({
        type: 'list',
        formulae: ['Listas!$A$1:$A$2'],
      });
      expect(libro.getWorksheet('Listas')!.getCell('A2').value).toBe(
        'Informática',
      );
      expect(libro.getWorksheet('Instrucciones')).toBeDefined();
      // La plantilla vacía se lee: solo el encabezado.
      expect(await leerArchivo(await generarPlantillaXlsx([]))).toHaveLength(1);
    });

    it('la plantilla CSV usa punto y coma y BOM para Excel en español', () => {
      const csv = generarPlantillaCsv().toString('utf8');

      expect(csv.charCodeAt(0)).toBe(0xfeff);
      expect(csv.slice(1)).toBe(
        'Título;Autores;Categoría;Fecha de publicación;Año de edición;Volumen;Ejemplares\r\n',
      );
    });
  });
});
