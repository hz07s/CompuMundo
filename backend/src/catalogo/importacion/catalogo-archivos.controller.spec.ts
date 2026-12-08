import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { ROLES_KEY } from '../../auth/decorators/roles.decorator';
import { Rol } from '../../usuarios/rol.enum';
import { ObrasService } from '../obras.service';
import { CatalogoArchivosController } from './catalogo-archivos.controller';
import { ImportacionCatalogoService } from './importacion-catalogo.service';

describe('CatalogoArchivosController (ADR-021)', () => {
  const usuario = {
    id: 'u-1',
    nombreUsuario: 'rquispe',
    rol: Rol.BIBLIOTECARIO,
  };
  const vistaPrevia = jest.fn().mockResolvedValue('vista');
  const importar = jest.fn().mockResolvedValue('importado');
  const obras = {
    categorias: jest.fn().mockResolvedValue(['Matemática']),
    datosExportacion: jest.fn().mockResolvedValue({
      obras: [
        {
          titulo: 'Álgebra',
          autores: ['Aurelio Baldor'],
          categoria: 'Matemática',
          fechaPublicacion: '2017-01-16',
          anioEdicion: 2017,
          volumen: null,
          total: 4,
          disponibles: 3,
        },
      ],
      ejemplares: [
        {
          codigo: 'CEDIS-2026-000001',
          titulo: 'Álgebra',
          volumen: null,
          categoria: 'Matemática',
          estado: 'PRESTADO',
          alta: new Date('2026-03-02T13:00:00Z'),
        },
      ],
    }),
  };
  const controller = new CatalogoArchivosController(
    { vistaPrevia, importar } as unknown as ImportacionCatalogoService,
    obras as unknown as ObrasService,
  );
  const archivo = { buffer: Buffer.from('x'), originalname: 'a.csv', size: 1 };

  async function leer(contenido: { getStream(): NodeJS.ReadableStream }) {
    const partes: Buffer[] = [];
    for await (const p of contenido.getStream()) partes.push(p as Buffer);
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(Buffer.concat(partes) as unknown as ArrayBuffer);
    return libro;
  }

  it('solo el Bibliotecario carga y exporta el catálogo', () => {
    expect(Reflect.getMetadata(ROLES_KEY, CatalogoArchivosController)).toEqual([
      Rol.BIBLIOTECARIO,
    ]);
  });

  it('delega la vista previa y la importación con el archivo subido', async () => {
    await expect(controller.vistaPrevia(archivo)).resolves.toBe('vista');
    await expect(controller.importar(usuario, archivo)).resolves.toBe(
      'importado',
    );
    expect(vistaPrevia).toHaveBeenCalledWith(archivo.buffer);
    expect(importar).toHaveBeenCalledWith(archivo.buffer, usuario);
  });

  it('sin archivo responde 400 con el error en el campo archivo', () => {
    expect(() => controller.vistaPrevia(undefined)).toThrow(
      BadRequestException,
    );
    expect(() =>
      controller.importar(usuario, { ...archivo, buffer: Buffer.alloc(0) }),
    ).toThrow(/Adjunte el archivo del catálogo/);
  });

  it('entrega la plantilla en Excel con las categorías y en CSV', async () => {
    const xlsx = await controller.plantillaXlsx();
    const libro = await leer(xlsx);

    expect(xlsx.getHeaders().disposition).toContain('plantilla-catalogo.xlsx');
    expect(libro.getWorksheet('Listas')!.getCell('A1').value).toBe(
      'Matemática',
    );
    expect(controller.plantillaCsv().getHeaders().type).toContain('text/csv');
  });

  it('exporta obras con disponibilidad y ejemplares para el inventario', async () => {
    const libro = await leer(await controller.exportar());

    const obra = libro.getWorksheet('Obras')!.getRow(2);
    expect(obra.getCell(1).value).toBe('Álgebra');
    expect(obra.getCell(4).value).toEqual(new Date('2017-01-16T00:00:00Z'));
    expect(obra.getCell(8).value).toBe(3);
    const ejemplar = libro.getWorksheet('Ejemplares')!.getRow(2);
    expect(ejemplar.getCell(1).value).toBe('CEDIS-2026-000001');
    expect(ejemplar.getCell(5).value).toBe('Prestado');
  });
});
