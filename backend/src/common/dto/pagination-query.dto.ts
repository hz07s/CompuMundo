import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export const MAX_PAGINA = 100_000;

/** Parámetros de paginación para listados: ?page=1&limit=20 */
export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGINA, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'La página debe ser un número entero' })
  @Min(1, { message: 'La página debe ser mayor o igual que 1' })
  // Sin tope, un número enorme desborda el OFFSET de PostgreSQL (error 500).
  @Max(MAX_PAGINA, { message: `La página no puede superar ${MAX_PAGINA}` })
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El tamaño de página debe ser un número entero' })
  @Min(1, { message: 'El tamaño de página debe ser mayor o igual que 1' })
  @Max(100, { message: 'El tamaño de página no puede superar 100' })
  limit: number = 20;

  get skip(): number {
    return (this.page - 1) * this.limit;
  }
}

/** Forma estándar de una respuesta paginada. */
export interface Paginated<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}
