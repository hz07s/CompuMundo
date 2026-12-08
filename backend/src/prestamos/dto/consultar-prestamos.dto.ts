import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { EstadoPrestamo } from '../entities/prestamo.entity';

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * HU-008 · Filtros de la consulta de préstamos. `desde` y `hasta` acotan la
 * fecha del préstamo (ambas incluidas). `q` busca por el código del ejemplar,
 * el título, el nombre del lector o los últimos 4 dígitos de su DNI.
 */
export class ConsultarPrestamosDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: EstadoPrestamo, enumName: 'EstadoPrestamo' })
  @IsOptional()
  @IsEnum(EstadoPrestamo, {
    message: `El estado debe ser uno de: ${Object.values(EstadoPrestamo).join(', ')}`,
  })
  estado?: EstadoPrestamo;

  @ApiPropertyOptional({
    example: 'CEDIS-2026-000001',
    description:
      'Código del ejemplar, título, nombre del lector o últimos 4 dígitos del DNI',
    maxLength: 100,
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La búsqueda debe ser texto' })
  @MaxLength(100, { message: 'La búsqueda admite hasta 100 caracteres' })
  q?: string;

  @ApiPropertyOptional({ example: '2026-11-01', format: 'date' })
  @IsOptional()
  @Matches(FORMATO_FECHA, {
    message: 'La fecha inicial debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'La fecha inicial no es una fecha válida' },
  )
  desde?: string;

  @ApiPropertyOptional({ example: '2026-11-30', format: 'date' })
  @IsOptional()
  @Matches(FORMATO_FECHA, {
    message: 'La fecha final debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'La fecha final no es una fecha válida' },
  )
  hasta?: string;
}

class EjemplarListadoDto {
  @ApiProperty({ example: 'CEDIS-2026-000001' })
  codigo!: string;

  @ApiProperty({ example: 'Cálculo diferencial' })
  titulo!: string;
}

class LectorListadoDto {
  @ApiProperty({ example: 'Ana' })
  nombres!: string;

  @ApiProperty({ example: 'Quispe' })
  apellidos!: string;

  @ApiProperty({ example: '****8912', description: 'DNI enmascarado (RNF-02)' })
  dni!: string;
}

/** Préstamo en la consulta del personal (HU-008). */
export class PrestamoListadoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: EstadoPrestamo, enumName: 'EstadoPrestamo' })
  estado!: EstadoPrestamo;

  @ApiProperty({ example: '2026-11-06', format: 'date' })
  fechaPrestamo!: string;

  @ApiProperty({ example: '2026-11-11', format: 'date' })
  fechaDevolucion!: string;

  @ApiProperty({ example: null, format: 'date', nullable: true, type: String })
  fechaDevuelto!: string | null;

  @ApiProperty({
    example: 0,
    description:
      'Días de atraso: hasta hoy si sigue vencido, o hasta la devolución si se devolvió tarde',
  })
  diasAtraso!: number;

  @ApiProperty({ nullable: true, type: String })
  justificacion!: string | null;

  @ApiProperty({ type: EjemplarListadoDto })
  ejemplar!: EjemplarListadoDto;

  @ApiProperty({ type: LectorListadoDto })
  lector!: LectorListadoDto;

  @ApiProperty({ example: 'cedisbiblio', nullable: true, type: String })
  registradoPor!: string | null;
}

export class PrestamosPaginadosDto {
  @ApiProperty({ type: [PrestamoListadoDto] })
  data!: PrestamoListadoDto[];

  @ApiProperty({ example: 42 })
  total!: number;

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: 20 })
  limit!: number;
}
