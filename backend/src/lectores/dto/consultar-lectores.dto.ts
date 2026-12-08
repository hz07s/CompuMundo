import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { CategoriaLector } from '../entities/lector.entity';
import { LectorResponseDto } from './lector-response.dto';

/**
 * HU-009 · Filtros del listado de lectores. `q` busca por nombres o apellidos
 * (sin distinguir mayúsculas ni tildes), por el DNI completo (8 dígitos) o por
 * sus últimos 4 dígitos, que es lo que el personal ve en pantalla.
 */
export class ConsultarLectoresDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    example: 'quispe',
    description: 'Nombre, apellido, DNI completo o sus últimos 4 dígitos',
    maxLength: 100,
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La búsqueda debe ser texto' })
  @MaxLength(100, { message: 'La búsqueda admite hasta 100 caracteres' })
  q?: string;

  @ApiPropertyOptional({ enum: CategoriaLector, enumName: 'CategoriaLector' })
  @IsOptional()
  @IsEnum(CategoriaLector, {
    message: `La categoría debe ser una de: ${Object.values(CategoriaLector).join(', ')}`,
  })
  categoria?: CategoriaLector;
}

export class LectoresPaginadosDto {
  @ApiProperty({ type: [LectorResponseDto] })
  data!: LectorResponseDto[];

  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;
}
