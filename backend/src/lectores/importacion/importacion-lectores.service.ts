import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { DataSource, In, QueryFailedError } from 'typeorm';
import type { UsuarioAutenticado } from '../../auth/auth.types';
import {
  generarPlantillaCsvGenerica,
  generarPlantillaGenerica,
  ubicarEncabezadoDe,
} from '../../common/importacion/esquema';
import {
  ArchivoInvalidoError,
  leerArchivo,
} from '../../common/importacion/lector-archivo';
import { enmascararDni } from '../../common/utils/dni';
import { esMenorDeEdad } from '../edad';
import { Lector } from '../entities/lector.entity';
import { LectoresService, normalizarCodigo } from '../lectores.service';
import {
  columnasLectores,
  leerFilaLector,
  type FilaLectorLeida,
} from './filas-lectores';
import {
  AccionImportacionLector,
  FilaImportacionLectorDto,
  ResultadoImportacionLectoresDto,
  ResumenImportacionLectoresDto,
  VistaPreviaLectoresDto,
} from './importacion-lectores.dto';

export const MAX_FILAS_LECTORES = 3000;

const ETIQUETA: Record<string, string> = Object.fromEntries(
  columnasLectores().map((c) => [c.campo, c.encabezado]),
);

/**
 * Carga de la nómina de lectores desde Excel o CSV (ADR-022): al inicio del
 * semestre, la lista de matriculados que exporta el sistema académico. Igual
 * que el catálogo, primero una vista previa y luego se guardan solo las
 * filas válidas. Un DNI ya registrado se omite sin cambios.
 */
@Injectable()
export class ImportacionLectoresService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly lectores: LectoresService,
  ) {}

  async plantillaXlsx(): Promise<Buffer> {
    return generarPlantillaGenerica({
      hoja: 'Lectores',
      columnas: columnasLectores(await this.lectores.escuelas()),
      instrucciones: [
        ['Cómo cargar la nómina de lectores', ''],
        [
          '1.',
          'Una fila por lector. Puede pegar la lista de matriculados del sistema académico.',
        ],
        [
          '2.',
          'Obligatorio: DNI, apellidos, nombres, categoría y fecha de nacimiento.',
        ],
        [
          '3.',
          'En CompuMundo, Lectores → Importar desde archivo: suba el archivo y revise la vista previa.',
        ],
        ['', ''],
        [
          'Lectores ya registrados',
          'Si el DNI ya existe, la fila se omite y el lector no cambia.',
        ],
        [
          'Menores de 18 años',
          'Requieren DNI y nombre del apoderado y el consentimiento firmado (RN-09, Ley 29733).',
        ],
        [
          'Código universitario',
          'El CUI permite buscar y verificar al lector con su carné. No puede repetirse.',
        ],
        ['Límite', `Hasta ${MAX_FILAS_LECTORES} filas por archivo.`],
      ],
      ejemplos: [
        [
          '72345678',
          'Quispe Mamani',
          'Ana Lucía',
          'Estudiante',
          '14/03/2005',
          '20231234',
          'Ingeniería de Sistemas',
          '',
          '',
          '',
        ],
        [
          '29456781',
          'Zegarra Pinto',
          'Jorge Luis',
          'Docente',
          '02/09/1978',
          '',
          'Ingeniería de Sistemas',
          '',
          '',
          '',
        ],
        [
          '78123456',
          'Ccama Choque',
          'Diego',
          'Estudiante',
          '20/01/2009',
          '20261007',
          'Ingeniería de Sistemas',
          '41234567',
          'Rosa Choque Vilca',
          'Sí',
        ],
      ],
    });
  }

  plantillaCsv(): Buffer {
    return generarPlantillaCsvGenerica(columnasLectores());
  }

  async vistaPrevia(
    archivo: Buffer,
    hoy: Date = new Date(),
  ): Promise<VistaPreviaLectoresDto> {
    const { filas, resumen } = await this.analizar(archivo, hoy);
    return { resumen, filas };
  }

  async importar(
    archivo: Buffer,
    usuario: UsuarioAutenticado,
    hoy: Date = new Date(),
  ): Promise<ResultadoImportacionLectoresDto> {
    const { filas, leidas, resumen } = await this.analizar(archivo, hoy);
    const nuevos = filas
      .filter((f) => f.accion === AccionImportacionLector.NUEVO)
      .map((f) => leidas.get(f.fila)!.datos);
    if (nuevos.length === 0) {
      throw this.archivoInvalido(
        'No hay lectores nuevos para registrar: todas las filas tienen errores o ya están registradas',
      );
    }
    try {
      await this.dataSource.transaction(async (m) => {
        for (let i = 0; i < nuevos.length; i += 500) {
          await m.insert(
            Lector,
            nuevos.slice(i, i + 500).map((d) => {
              const menor = esMenorDeEdad(d.fechaNacimiento, hoy);
              return {
                dni: d.dni,
                codigo: normalizarCodigo(d.codigo),
                escuela: d.escuela ?? null,
                nombres: d.nombres,
                apellidos: d.apellidos,
                categoria: d.categoria,
                fechaNacimiento: d.fechaNacimiento,
                apoderadoDni: menor ? (d.apoderadoDni ?? null) : null,
                apoderadoNombre: menor ? (d.apoderadoNombre ?? null) : null,
                consentimientoApoderado: menor
                  ? d.consentimientoApoderado === true
                  : false,
                creadoPor: usuario.id,
                actualizadoPor: usuario.id,
              };
            }),
          );
        }
      });
    } catch (error) {
      // Alguien registró el mismo DNI o código mientras tanto.
      if (error instanceof QueryFailedError) {
        throw new ConflictException(
          'Otro usuario registró uno de estos lectores mientras tanto. Vuelva a revisar el archivo',
        );
      }
      throw error;
    }
    return { resumen, registrados: nuevos.length };
  }

  private archivoInvalido(mensaje: string): BadRequestException {
    return new BadRequestException({
      error: 'Bad Request',
      message: mensaje,
      errors: { archivo: [mensaje] },
    });
  }

  private async analizar(archivo: Buffer, hoy: Date) {
    let tabla;
    let encabezado;
    try {
      tabla = await leerArchivo(archivo);
      encabezado = ubicarEncabezadoDe(tabla, columnasLectores(), 'lectores');
    } catch (e) {
      if (e instanceof ArchivoInvalidoError)
        throw this.archivoInvalido(e.message);
      throw e;
    }
    const datos = tabla
      .map((celdas, i) => ({ celdas, fila: i + 1 }))
      .slice(encabezado.filaEncabezado + 1)
      .filter(({ celdas }) => celdas.some((c) => c !== '' && c !== undefined));
    if (datos.length === 0) {
      throw this.archivoInvalido(
        'El archivo no tiene filas para importar debajo del encabezado',
      );
    }
    if (datos.length > MAX_FILAS_LECTORES) {
      throw this.archivoInvalido(
        `El archivo tiene ${datos.length} filas; el máximo por importación es ${MAX_FILAS_LECTORES}. Divídalo en varios archivos`,
      );
    }

    const leidas: FilaLectorLeida[] = [];
    for (const { celdas, fila } of datos) {
      const l = await leerFilaLector(celdas, encabezado.columnas, fila);
      if (Object.keys(l.errores).length === 0) {
        // Reglas del servicio: formato del DNI (IDniValidator), fechas y RN-09.
        for (const [campo, mensajes] of Object.entries(
          await this.lectores.erroresDeAlta(l.datos, hoy),
        )) {
          l.errores[campo] ??= [mensajes[0]];
        }
      }
      leidas.push(l);
    }

    const repo = this.dataSource.getRepository(Lector);
    const dnis = leidas.map((l) => l.datos.dni).filter(Boolean);
    const codigos = leidas
      .map((l) => normalizarCodigo(l.datos.codigo))
      .filter((c): c is string => !!c);
    const [conDni, conCodigo] = await Promise.all([
      dnis.length
        ? repo.find({ select: { dni: true }, where: { dni: In(dnis) } })
        : [],
      codigos.length
        ? repo.find({
            select: { dni: true, codigo: true },
            where: { codigo: In(codigos) },
          })
        : [],
    ]);
    const dniRegistrado = new Set(conDni.map((l) => l.dni));
    const duenoCodigo = new Map(conCodigo.map((l) => [l.codigo, l.dni]));

    const dniEnFila = new Map<string, number>();
    const codigoEnFila = new Map<string, number>();
    const filas: FilaImportacionLectorDto[] = leidas.map((l) => {
      const errores = Object.entries(l.errores).map(
        ([campo, mensajes]) => `${ETIQUETA[campo] ?? campo}: ${mensajes[0]}`,
      );
      const codigo = normalizarCodigo(l.datos.codigo);
      let accion = AccionImportacionLector.ERROR;
      if (errores.length === 0) {
        if (dniEnFila.has(l.datos.dni)) {
          errores.push(
            `DNI: repetido en la fila ${dniEnFila.get(l.datos.dni)}`,
          );
        } else if (dniRegistrado.has(l.datos.dni)) {
          accion = AccionImportacionLector.EXISTENTE;
        } else if (codigo && codigoEnFila.has(codigo)) {
          errores.push(
            `Código universitario: repetido en la fila ${codigoEnFila.get(codigo)}`,
          );
        } else if (codigo && duenoCodigo.has(codigo)) {
          errores.push(
            'Código universitario: ya pertenece a otro lector registrado',
          );
        } else {
          accion = AccionImportacionLector.NUEVO;
        }
        dniEnFila.set(l.datos.dni, dniEnFila.get(l.datos.dni) ?? l.fila);
        if (codigo)
          codigoEnFila.set(codigo, codigoEnFila.get(codigo) ?? l.fila);
      }
      const nacimiento = /^\d{4}-\d{2}-\d{2}$/.test(
        l.datos.fechaNacimiento ?? '',
      )
        ? l.datos.fechaNacimiento
        : null;
      return {
        fila: l.fila,
        accion,
        dni: l.datos.dni ? enmascararDni(l.datos.dni) : '',
        apellidos: l.datos.apellidos ?? '',
        nombres: l.datos.nombres ?? '',
        categoria: l.datos.categoria || null,
        codigo,
        escuela: l.datos.escuela ?? null,
        esMenor: nacimiento ? esMenorDeEdad(nacimiento, hoy) : false,
        errores,
        avisos:
          accion === AccionImportacionLector.EXISTENTE
            ? ['Ya está registrado: se omite sin cambios']
            : errores.length
              ? []
              : l.avisos,
      };
    });

    const contar = (a: AccionImportacionLector) =>
      filas.filter((f) => f.accion === a).length;
    const resumen: ResumenImportacionLectoresDto = {
      filas: filas.length,
      nuevos: contar(AccionImportacionLector.NUEVO),
      existentes: contar(AccionImportacionLector.EXISTENTE),
      filasConError: contar(AccionImportacionLector.ERROR),
    };
    return {
      filas,
      leidas: new Map(leidas.map((l) => [l.fila, l])),
      resumen,
    };
  }
}
