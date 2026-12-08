import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

/** Búsqueda en el catálogo: título, autor, categoría o código de ejemplar, sin distinguir tildes. */
export class ConsultarObrasDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: 'arguedas',
    description: 'Título, autor, categoría o código de ejemplar',
    maxLength: 100,
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La búsqueda debe ser texto' })
  @MaxLength(100, { message: 'La búsqueda admite hasta 100 caracteres' })
  q?: string;

  @ApiPropertyOptional({ example: 'Literatura peruana', maxLength: 100 })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La categoría debe ser texto' })
  @MaxLength(100, { message: 'La categoría admite hasta 100 caracteres' })
  categoria?: string;
}
