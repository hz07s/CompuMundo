import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  SIN_TILDES,
  escaparLike,
  sinTildes,
} from '../../common/utils/busqueda';
import { hoyEnLima } from '../../prestamos/dias-habiles.service';
import {
  CatalogoPublicoDto,
  ConsultarCatalogoPublicoDto,
} from './catalogo-publico.dto';

interface FilaObra {
  id: string;
  titulo: string;
  autores: string[];
  categoria: string;
  anio_edicion: number;
  volumen: number | null;
  ejemplares: string;
  disponibles: string;
  proxima: string | null;
  total: string;
}

/**
 * ADR-023 · Catálogo público: los estudiantes ven si una obra está disponible
 * sin iniciar sesión ni ir a la biblioteca. Solo datos bibliográficos y
 * conteos: nunca códigos de ejemplar, lectores ni préstamos individuales.
 */
@Injectable()
export class CatalogoPublicoService {
  constructor(private readonly dataSource: DataSource) {}

  async buscar(
    {
      q,
      categoria,
      disponibles,
      page,
      limit,
      skip,
    }: ConsultarCatalogoPublicoDto,
    ahora: Date = new Date(),
  ): Promise<CatalogoPublicoDto> {
    const parametros: unknown[] = [hoyEnLima(ahora)];
    const filtros: string[] = ['o.activo'];
    const p = (valor: unknown) => {
      parametros.push(valor);
      return `$${parametros.length}`;
    };
    if (categoria) filtros.push(`o.categoria = ${p(categoria)}`);
    if (q) {
      // Cada palabra debe aparecer en el título, los autores o la categoría.
      for (const palabra of q.split(/\s+/).filter(Boolean)) {
        const patron = p(`%${escaparLike(sinTildes(palabra))}%`);
        filtros.push(
          `(${SIN_TILDES('o.titulo')} LIKE ${patron} OR ${SIN_TILDES("array_to_string(o.autores, ' ')")} LIKE ${patron} OR ${SIN_TILDES('o.categoria')} LIKE ${patron})`,
        );
      }
    }
    const condicionDisponibles = disponibles ? ' AND c.disponibles > 0' : '';
    const filas = await this.dataSource.query<FilaObra[]>(
      `WITH c AS (
         SELECT e.obra_id,
                count(*) AS ejemplares,
                count(*) FILTER (WHERE e.estado = 'DISPONIBLE') AS disponibles
           FROM ejemplares e WHERE e.activo GROUP BY e.obra_id
       )
       SELECT o.id, o.titulo, o.autores, o.categoria, o.anio_edicion, o.volumen,
              c.ejemplares, c.disponibles,
              (SELECT to_char(min(pr.fecha_devolucion), 'YYYY-MM-DD')
                 FROM prestamos pr JOIN ejemplares x ON x.id = pr.ejemplar_id
                WHERE x.obra_id = o.id AND x.activo
                  AND pr.estado = 'VIGENTE' AND pr.fecha_devolucion >= $1) AS proxima,
              count(*) OVER () AS total
         FROM obras o JOIN c ON c.obra_id = o.id
        WHERE ${filtros.join(' AND ')}${condicionDisponibles}
        ORDER BY ${SIN_TILDES('o.titulo')}, o.volumen NULLS FIRST, o.anio_edicion DESC, o.id
        LIMIT ${p(limit)} OFFSET ${p(skip)}`,
      parametros,
    );
    return {
      data: filas.map((f) => {
        const disp = Number(f.disponibles);
        return {
          id: f.id,
          titulo: f.titulo,
          autores: f.autores,
          categoria: f.categoria,
          anioEdicion: Number(f.anio_edicion),
          volumen: f.volumen === null ? null : Number(f.volumen),
          ejemplares: Number(f.ejemplares),
          disponibles: disp,
          proximaDevolucion: disp > 0 ? null : f.proxima,
        };
      }),
      total: filas.length ? Number(filas[0].total) : 0,
      page,
      limit,
    };
  }

  /** Categorías con al menos un ejemplar activo. */
  async categorias(): Promise<string[]> {
    const filas = await this.dataSource.query<{ categoria: string }[]>(
      `SELECT DISTINCT o.categoria FROM obras o
        WHERE o.activo AND EXISTS (SELECT 1 FROM ejemplares e WHERE e.obra_id = o.id AND e.activo)
        ORDER BY o.categoria`,
    );
    return filas.map((f) => f.categoria);
  }
}
