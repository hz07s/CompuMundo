import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

/** Búsqueda del catálogo público (ADR-023): título, autor o categoría. */
export class ConsultarCatalogoPublicoDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: 'algoritmos',
    description: 'Título, autor o categoría, sin distinguir tildes',
    maxLength: 100,
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La búsqueda debe ser texto' })
  @MaxLength(100, { message: 'La búsqueda admite hasta 100 caracteres' })
  q?: string;

  @ApiPropertyOptional({ example: 'Bases de datos', maxLength: 100 })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La categoría debe ser texto' })
  @MaxLength(100, { message: 'La categoría admite hasta 100 caracteres' })
  categoria?: string;

  @ApiPropertyOptional({
    description: 'Solo obras con al menos un ejemplar disponible ahora',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean({ message: '«disponibles» debe ser true o false' })
  disponibles?: boolean;
}

/** Obra en el catálogo público: sin códigos de ejemplar ni datos de lectores. */
export class ObraPublicaDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Introducción a los algoritmos' })
  titulo!: string;

  @ApiProperty({ example: ['Thomas H. Cormen'], type: [String] })
  autores!: string[];

  @ApiProperty({ example: 'Algoritmos y estructuras de datos' })
  categoria!: string;

  @ApiProperty({ example: 2022 })
  anioEdicion!: number;

  @ApiProperty({ example: null, nullable: true, type: Number })
  volumen!: number | null;

  @ApiProperty({ example: 4, description: 'Ejemplares en la biblioteca' })
  ejemplares!: number;

  @ApiProperty({ example: 1, description: 'Disponibles para préstamo ahora' })
  disponibles!: number;

  @ApiProperty({
    example: '2026-12-14',
    nullable: true,
    type: String,
    description:
      'Si no hay ninguno disponible: la fecha pactada más próxima de devolución (aproximada)',
  })
  proximaDevolucion!: string | null;
}

export class CatalogoPublicoDto {
  @ApiProperty({ type: [ObraPublicaDto] })
  data!: ObraPublicaDto[];

  @ApiProperty({ example: 65 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;
}
