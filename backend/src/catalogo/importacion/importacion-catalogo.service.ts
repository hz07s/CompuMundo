import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { UsuarioAutenticado } from '../../auth/auth.types';
import { CodigoEjemplarService } from '../codigo-ejemplar.service';
import { Ejemplar } from '../entities/ejemplar.entity';
import { Obra } from '../entities/obra.entity';
import {
  erroresLegibles,
  esFilaVacia,
  leerFila,
  normalizar,
  ubicarEncabezado,
  type FilaLeida,
} from './filas-catalogo';
import {
  AccionImportacion,
  FilaImportacionDto,
  ObraImportadaDto,
  ResultadoImportacionDto,
  ResumenImportacionDto,
  VistaPreviaImportacionDto,
} from './importacion.dto';
import {
  ArchivoInvalidoError,
  leerArchivo,
} from '../../common/importacion/lector-archivo';

export const MAX_FILAS_IMPORTACION = 2000;
export const MAX_EJEMPLARES_IMPORTACION = 5000;

/** Misma obra = mismo título, autores, volumen y año de edición (sin mirar tildes ni mayúsculas). */
export function claveObra(o: {
  titulo: string;
  autores: string[];
  volumen?: number | null;
  anioEdicion: number;
}): string {
  const autores = o.autores.map(normalizar).sort().join('|');
  return `${normalizar(o.titulo)}#${autores}#${o.volumen ?? ''}#${o.anioEdicion}`;
}

interface Analisis {
  filas: FilaImportacionDto[];
  leidas: Map<number, FilaLeida>;
  /** Obra del catálogo que corresponde a cada clave existente. */
  existentes: Map<string, string>;
  resumen: ResumenImportacionDto;
}

/**
 * Carga masiva del catálogo desde Excel o CSV (ADR-021). Dos pasos: la vista
 * previa valida todo sin guardar nada; la importación vuelve a validar el
 * mismo archivo y guarda solo las filas válidas en una transacción.
 */
@Injectable()
export class ImportacionCatalogoService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly codigos: CodigoEjemplarService,
  ) {}

  async vistaPrevia(
    archivo: Buffer,
    ahora: Date = new Date(),
  ): Promise<VistaPreviaImportacionDto> {
    const { filas, resumen } = await this.analizar(archivo, ahora);
    return { resumen, filas };
  }

  async importar(
    archivo: Buffer,
    usuario: UsuarioAutenticado,
    ahora: Date = new Date(),
  ): Promise<ResultadoImportacionDto> {
    const analisis = await this.analizar(archivo, ahora);
    if (analisis.resumen.filasValidas === 0) {
      throw this.archivoInvalido(
        'Ninguna fila se puede importar. Corrija los errores e inténtelo de nuevo',
      );
    }

    // Agrupa por obra: las filas repetidas suman ejemplares a la primera.
    const grupos = new Map<
      string,
      {
        leida: FilaLeida;
        cantidad: number;
        obraId?: string;
        existente: boolean;
      }
    >();
    for (const f of analisis.filas) {
      if (f.accion === AccionImportacion.ERROR) continue;
      const leida = analisis.leidas.get(f.fila)!;
      const clave = claveObra(leida.datos);
      const grupo = grupos.get(clave);
      if (grupo) grupo.cantidad += leida.datos.cantidad;
      else
        grupos.set(clave, {
          leida,
          cantidad: leida.datos.cantidad,
          obraId: analisis.existentes.get(clave),
          existente: analisis.existentes.has(clave),
        });
    }

    const obras = await this.dataSource.transaction(async (m) => {
      const lista = [...grupos.values()];
      const nuevas = lista.filter((g) => !g.existente);
      if (nuevas.length) {
        const insertadas = await m.insert(
          Obra,
          nuevas.map(({ leida: { datos } }) => ({
            titulo: datos.titulo,
            categoria: datos.categoria,
            autores: datos.autores,
            fechaPublicacion: datos.fechaPublicacion,
            volumen: datos.volumen ?? null,
            anioEdicion: datos.anioEdicion,
            creadoPor: usuario.id,
            actualizadoPor: usuario.id,
          })),
        );
        nuevas.forEach((g, i) => {
          g.obraId = insertadas.identifiers[i].id as string;
        });
      }

      // Un solo rango de códigos para todo el archivo, consecutivo por obra.
      const total = lista.reduce((s, g) => s + g.cantidad, 0);
      const codigos = await this.codigos.reservar(m, total, ahora);
      let i = 0;
      const resultado: ObraImportadaDto[] = lista.map((g) => {
        const asignados = codigos.slice(i, i + g.cantidad);
        i += g.cantidad;
        return {
          obraId: g.obraId!,
          titulo: g.leida.datos.titulo,
          volumen: g.leida.datos.volumen ?? null,
          existente: g.existente,
          codigos: asignados,
        };
      });
      const ejemplares = resultado.flatMap((o) =>
        o.codigos.map((codigo) => ({
          obraId: o.obraId,
          codigo,
          creadoPor: usuario.id,
          actualizadoPor: usuario.id,
        })),
      );
      for (let k = 0; k < ejemplares.length; k += 1000) {
        await m.insert(Ejemplar, ejemplares.slice(k, k + 1000));
      }
      const existentes = resultado.filter((o) => o.existente);
      if (existentes.length) {
        await m.update(
          Obra,
          existentes.map((o) => o.obraId),
          { actualizadoPor: usuario.id },
        );
      }
      return resultado;
    });

    return { resumen: analisis.resumen, obras };
  }

  private archivoInvalido(mensaje: string): BadRequestException {
    return new BadRequestException({
      error: 'Bad Request',
      message: mensaje,
      errors: { archivo: [mensaje] },
    });
  }

  private async analizar(archivo: Buffer, ahora: Date): Promise<Analisis> {
    let tabla;
    let encabezado;
    try {
      tabla = await leerArchivo(archivo);
      encabezado = ubicarEncabezado(tabla);
    } catch (e) {
      if (e instanceof ArchivoInvalidoError) {
        throw this.archivoInvalido(e.message);
      }
      throw e;
    }
    const { filaEncabezado, columnas } = encabezado;
    const datos = tabla
      .map((celdas, i) => ({ celdas, fila: i + 1 }))
      .slice(filaEncabezado + 1)
      .filter(({ celdas }) => !esFilaVacia(celdas));
    if (datos.length === 0) {
      throw this.archivoInvalido(
        'El archivo no tiene filas para importar debajo del encabezado',
      );
    }
    if (datos.length > MAX_FILAS_IMPORTACION) {
      throw this.archivoInvalido(
        `El archivo tiene ${datos.length} filas; el máximo por importación es ${MAX_FILAS_IMPORTACION}. Divídalo en varios archivos`,
      );
    }

    const leidas = await Promise.all(
      datos.map(({ celdas, fila }) => leerFila(celdas, columnas, fila, ahora)),
    );
    const { existentes, categorias } = await this.catalogoActual();

    const vistas = new Map<string, number>();
    const filas: FilaImportacionDto[] = leidas.map((l) => {
      const errores = erroresLegibles(l.errores);
      // En una fila con errores, los avisos solo distraen.
      const avisos = errores.length ? [] : [...l.avisos];
      let accion = AccionImportacion.ERROR;
      let filaOriginal: number | undefined;
      if (errores.length === 0) {
        // Respeta la escritura de una categoría que ya existe.
        const canonica = categorias.get(normalizar(l.datos.categoria));
        if (canonica && canonica !== l.datos.categoria) {
          avisos.push(`Categoría registrada como «${canonica}»`);
          l.datos.categoria = canonica;
        }
        const clave = claveObra(l.datos);
        if (vistas.has(clave)) {
          accion = AccionImportacion.REPETIDA;
          filaOriginal = vistas.get(clave);
        } else {
          vistas.set(clave, l.fila);
          accion = existentes.has(clave)
            ? AccionImportacion.EXISTENTE
            : AccionImportacion.NUEVA;
        }
      }
      return {
        fila: l.fila,
        accion,
        titulo: l.datos.titulo ?? '',
        autores: l.datos.autores ?? [],
        categoria: l.datos.categoria ?? '',
        fechaPublicacion: l.datos.fechaPublicacion ?? '',
        anioEdicion: Number.isInteger(l.datos.anioEdicion)
          ? l.datos.anioEdicion
          : null,
        volumen: Number.isInteger(l.datos.volumen)
          ? (l.datos.volumen ?? null)
          : null,
        cantidad: Number.isInteger(l.datos.cantidad) ? l.datos.cantidad : 0,
        ...(filaOriginal !== undefined && { filaOriginal }),
        errores,
        avisos,
      };
    });

    const validas = filas.filter((f) => f.accion !== AccionImportacion.ERROR);
    const resumen: ResumenImportacionDto = {
      filas: filas.length,
      filasValidas: validas.length,
      filasConError: filas.length - validas.length,
      obrasNuevas: validas.filter((f) => f.accion === AccionImportacion.NUEVA)
        .length,
      obrasExistentes: validas.filter(
        (f) => f.accion === AccionImportacion.EXISTENTE,
      ).length,
      ejemplares: validas.reduce((s, f) => s + f.cantidad, 0),
    };
    if (resumen.ejemplares > MAX_EJEMPLARES_IMPORTACION) {
      throw this.archivoInvalido(
        `El archivo suma ${resumen.ejemplares} ejemplares; el máximo por importación es ${MAX_EJEMPLARES_IMPORTACION}. Divídalo en varios archivos`,
      );
    }
    return {
      filas,
      leidas: new Map(leidas.map((l) => [l.fila, l])),
      existentes,
      resumen,
    };
  }

  /** Claves de las obras activas y escritura de cada categoría usada. */
  private async catalogoActual(): Promise<{
    existentes: Map<string, string>;
    categorias: Map<string, string>;
  }> {
    const obras = await this.dataSource.getRepository(Obra).find({
      select: {
        id: true,
        titulo: true,
        autores: true,
        volumen: true,
        anioEdicion: true,
        categoria: true,
      },
      where: { activo: true },
      order: { creadoEn: 'ASC' },
    });
    const existentes = new Map<string, string>();
    const categorias = new Map<string, string>();
    for (const o of obras) {
      const clave = claveObra(o);
      if (!existentes.has(clave)) existentes.set(clave, o.id);
      const cat = normalizar(o.categoria);
      if (!categorias.has(cat)) categorias.set(cat, o.categoria);
    }
    return { existentes, categorias };
  }
}
