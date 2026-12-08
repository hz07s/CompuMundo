import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { MorosidadService } from '../../prestamos/morosidad.service';
import { ReglasPrestamoService } from '../../prestamos/reglas-prestamo.service';
import { Rol } from '../../usuarios/rol.enum';
import { CategoriaLector, Lector } from '../entities/lector.entity';
import { LectoresService } from '../lectores.service';
import { FormatoDniValidator } from '../validacion/formato-dni.validator';
import {
  categoriaDeTexto,
  completarDni,
  fechaDeNacimiento,
} from './filas-lectores';
import { AccionImportacionLector } from './importacion-lectores.dto';
import {
  ImportacionLectoresService,
  MAX_FILAS_LECTORES,
} from './importacion-lectores.service';

// 09/dic/2026 en Lima.
const HOY = new Date('2026-12-09T15:00:00Z');
const usuario = { id: 'u-1', nombreUsuario: 'rquispe', rol: Rol.BIBLIOTECARIO };
const ENCABEZADO =
  'DNI;Apellidos;Nombres;Categoría;Fecha de nacimiento;Código universitario;Escuela profesional;DNI del apoderado;Apoderado;Consentimiento firmado';

function csv(...filas: string[]): Buffer {
  return Buffer.from([ENCABEZADO, ...filas].join('\n'), 'utf8');
}

describe('Importación de lectores (ADR-022)', () => {
  describe('lectura de celdas', () => {
    it('completa el DNI al que Excel le quitó el cero inicial', () => {
      expect(completarDni('6123456')).toEqual({
        dni: '06123456',
        completado: true,
      });
      expect(completarDni('72345678')).toEqual({
        dni: '72345678',
        completado: false,
      });
    });

    it('acepta las categorías con sinónimos de la nómina', () => {
      expect(categoriaDeTexto('Alumno')).toBe(CategoriaLector.ESTUDIANTE);
      expect(categoriaDeTexto('PROFESOR')).toBe(CategoriaLector.DOCENTE);
      expect(categoriaDeTexto('Personal administrativo')).toBe(
        CategoriaLector.ADMINISTRATIVO,
      );
      expect(categoriaDeTexto('Visitante')).toBeNull();
    });

    it('lee la fecha de nacimiento en DD/MM/AAAA, ISO o como fecha de Excel', () => {
      expect(fechaDeNacimiento('14/03/2005')).toBe('2005-03-14');
      expect(fechaDeNacimiento('2005-03-14')).toBe('2005-03-14');
      expect(fechaDeNacimiento(new Date('2005-03-14T00:00:00Z'))).toBe(
        '2005-03-14',
      );
      expect(fechaDeNacimiento('31/02/2005')).toBeNull();
      expect(fechaDeNacimiento('marzo 2005')).toBeNull();
    });
  });

  describe('servicio', () => {
    let registrados: Partial<Lector>[];
    let manager: { insert: jest.Mock };
    let service: ImportacionLectoresService;

    beforeEach(() => {
      registrados = [
        { dni: '40000001', codigo: null },
        { dni: '40000002', codigo: '20190001' },
      ];
      manager = { insert: jest.fn() };
      const repo = {
        find: jest.fn(
          ({
            where,
          }: {
            where: { dni?: { value: string[] }; codigo?: { value: string[] } };
          }) =>
            Promise.resolve(
              registrados.filter((l) =>
                where.dni
                  ? where.dni.value.includes(l.dni!)
                  : where.codigo!.value.includes(l.codigo ?? ''),
              ),
            ),
        ),
      };
      const dataSource = {
        getRepository: () => repo,
        transaction: (fn: (m: EntityManager) => Promise<unknown>) =>
          fn(manager as unknown as EntityManager),
      };
      const lectores = new LectoresService(
        {} as Repository<Lector>,
        new FormatoDniValidator(),
        {} as MorosidadService,
        {} as ReglasPrestamoService,
      );
      service = new ImportacionLectoresService(
        dataSource as unknown as DataSource,
        lectores,
      );
    });

    it('clasifica cada fila: nuevo, ya registrado o con errores', async () => {
      const r = await service.vistaPrevia(
        csv(
          '72345678;Quispe Mamani;Ana Lucía;Estudiante;14/03/2005;20231234;Ingeniería de Sistemas;;;',
          '40000001;Zegarra Pinto;Jorge;Docente;02/09/1978;;;;;',
          '7234567X;Ríos;Luz;Estudiante;01/01/2004;;;;;',
          '72345699;Ccama;Diego;Visitante;01/01/2004;;;;;',
          '72345611;Huamán;Rosa;Estudiante;30/02/2004;;;;;',
        ),
        HOY,
      );

      expect(r.resumen).toEqual({
        filas: 5,
        nuevos: 1,
        existentes: 1,
        filasConError: 3,
      });
      expect(r.filas[0]).toMatchObject({
        fila: 2,
        accion: AccionImportacionLector.NUEVO,
        dni: '****5678',
        codigo: '20231234',
        escuela: 'Ingeniería de Sistemas',
        esMenor: false,
        errores: [],
      });
      expect(r.filas[1].accion).toBe(AccionImportacionLector.EXISTENTE);
      expect(r.filas[2].errores[0]).toMatch(/^DNI: /);
      expect(r.filas[3].errores[0]).toMatch(/«Visitante» no es una categoría/);
      expect(r.filas[4].errores[0]).toMatch(/DD\/MM\/AAAA/);
    });

    it('RN-09: un menor sin apoderado ni consentimiento no se importa', async () => {
      const r = await service.vistaPrevia(
        csv(
          '78123456;Ccama Choque;Diego;Estudiante;20/01/2010;;;;;',
          '78123457;Ccama Choque;Rut;Estudiante;20/01/2010;;;41234567;Rosa Choque Vilca;Sí',
        ),
        HOY,
      );

      expect(r.filas[0].accion).toBe(AccionImportacionLector.ERROR);
      expect(r.filas[0].esMenor).toBe(true);
      expect(r.filas[0].errores.join(' ')).toMatch(/apoderado/);
      expect(r.filas[1]).toMatchObject({
        accion: AccionImportacionLector.NUEVO,
        esMenor: true,
      });
    });

    it('detecta DNI y código repetidos en el archivo o ya usados', async () => {
      const r = await service.vistaPrevia(
        csv(
          '72345678;Quispe;Ana;Estudiante;14/03/2005;20231234;;;;',
          '72345678;Quispe;Ana;Estudiante;14/03/2005;;;;;',
          '72345679;Mamani;Luis;Estudiante;14/03/2005;20231234;;;;',
          '72345680;Pari;Eva;Estudiante;14/03/2005;20190001;;;;',
        ),
        HOY,
      );

      expect(r.filas.map((f) => f.errores[0] ?? f.accion)).toEqual([
        AccionImportacionLector.NUEVO,
        'DNI: repetido en la fila 2',
        'Código universitario: repetido en la fila 2',
        'Código universitario: ya pertenece a otro lector registrado',
      ]);
    });

    it('lee un Excel con el DNI como número y registra solo los nuevos', async () => {
      const libro = new ExcelJS.Workbook();
      const hoja = libro.addWorksheet('Nómina');
      hoja.addRow(['Nómina 2026-B · EPIS']);
      hoja.addRow([
        'CUI',
        'Apellidos',
        'Nombres',
        'Tipo',
        'Fecha de nacimiento',
        'DNI',
        'Escuela',
      ]);
      hoja.addRow([
        20231234,
        'Quispe',
        'Ana',
        'Alumna',
        new Date('2005-03-14T00:00:00Z'),
        6123456,
        'Ingeniería de Sistemas',
      ]);
      hoja.addRow([
        20190001,
        'Zegarra',
        'Jorge',
        'Docente',
        '02/09/1978',
        40000001,
        '',
      ]);
      const archivo = Buffer.from(await libro.xlsx.writeBuffer());

      const r = await service.importar(archivo, usuario, HOY);

      expect(r).toEqual({
        resumen: { filas: 2, nuevos: 1, existentes: 1, filasConError: 0 },
        registrados: 1,
      });
      expect(manager.insert).toHaveBeenCalledWith(Lector, [
        expect.objectContaining({
          dni: '06123456',
          codigo: '20231234',
          categoria: CategoriaLector.ESTUDIANTE,
          fechaNacimiento: '2005-03-14',
          escuela: 'Ingeniería de Sistemas',
          apoderadoDni: null,
          consentimientoApoderado: false,
          creadoPor: 'u-1',
        }),
      ]);
    });

    it('sin lectores nuevos no guarda nada', async () => {
      await expect(
        service.importar(
          csv('40000001;Zegarra;Jorge;Docente;02/09/1978;;;;;'),
          usuario,
          HOY,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(manager.insert).not.toHaveBeenCalled();
    });

    it('rechaza un archivo sin las columnas obligatorias o demasiado grande', async () => {
      await expect(
        service.vistaPrevia(Buffer.from('DNI;Apellidos;Nombres\n1;2;3'), HOY),
      ).rejects.toThrow(
        /Faltan columnas obligatorias: Categoría, Fecha de nacimiento/,
      );
      const filas = Array.from(
        { length: MAX_FILAS_LECTORES + 1 },
        (_, i) => `${String(10000000 + i)};A;B;Estudiante;01/01/2000;;;;;`,
      );
      await expect(service.vistaPrevia(csv(...filas), HOY)).rejects.toThrow(
        /máximo por importación/,
      );
    });

    it('genera la plantilla con la hoja de lectores', async () => {
      jest
        .spyOn(LectoresService.prototype, 'escuelas')
        .mockResolvedValue(['Ingeniería de Sistemas']);
      const libro = new ExcelJS.Workbook();
      await libro.xlsx.load(
        (await service.plantillaXlsx()) as unknown as ArrayBuffer,
      );
      const fila = libro.getWorksheet('Lectores')!.getRow(1)
        .values as unknown[];
      expect(fila.slice(1, 6)).toEqual([
        'DNI',
        'Apellidos',
        'Nombres',
        'Categoría',
        'Fecha de nacimiento',
      ]);
      expect(service.plantillaCsv().toString('utf8')).toContain(
        'DNI;Apellidos;Nombres;Categoría',
      );
    });
  });
});
