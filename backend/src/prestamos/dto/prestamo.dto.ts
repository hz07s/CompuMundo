import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';
import { EstadoPrestamo } from '../entities/prestamo.entity';

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class CrearPrestamoDto {
  @ApiProperty({
    format: 'uuid',
    description: 'Lector obtenido en la verificación presencial',
  })
  @IsNotEmpty({ message: 'El lector es obligatorio' })
  @IsUUID('4', { message: 'El lector no es válido' })
  lectorId!: string;

  @ApiProperty({ example: 'CEDIS-2026-000001' })
  @Trim()
  @IsNotEmpty({ message: 'El código del ejemplar es obligatorio' })
  @IsString({ message: 'El código del ejemplar debe ser texto' })
  @MaxLength(20, {
    message: 'El código del ejemplar admite hasta 20 caracteres',
  })
  codigoEjemplar!: string;

  @ApiPropertyOptional({
    maxLength: 500,
    description:
      'Justificación escrita del Bibliotecario. Obligatoria si el lector está en advertencia por morosidad (RN-02).',
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La justificación debe ser texto' })
  @MaxLength(500, { message: 'La justificación admite hasta 500 caracteres' })
  justificacion?: string;

  @ApiPropertyOptional({
    example: '2026-12-07',
    format: 'date',
    description:
      'Solo para el registro diferido (R-07): fecha real del préstamo anotado en la planilla de contingencia, hasta 7 días atrás. Exige motivoContingencia.',
  })
  @IsOptional()
  @Matches(FORMATO_FECHA, {
    message: 'La fecha del préstamo debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'La fecha del préstamo no es una fecha válida' },
  )
  fechaPrestamo?: string;

  @ApiPropertyOptional({
    maxLength: 500,
    description: 'Motivo del registro diferido, p. ej. «Corte de internet».',
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'El motivo debe ser texto' })
  @MaxLength(500, { message: 'El motivo admite hasta 500 caracteres' })
  motivoContingencia?: string;
}

/** Cuerpo opcional de la devolución: solo para el registro diferido (R-07). */
export class RegistrarDevolucionDto {
  @ApiPropertyOptional({
    example: '2026-12-07',
    format: 'date',
    description:
      'Fecha real de la devolución anotada en la planilla, hasta 7 días atrás. Exige motivoContingencia.',
  })
  @IsOptional()
  @Matches(FORMATO_FECHA, {
    message: 'La fecha de devolución debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'La fecha de devolución no es una fecha válida' },
  )
  fechaDevuelto?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @Trim()
  @IsOptional()
  @IsString({ message: 'El motivo debe ser texto' })
  @MaxLength(500, { message: 'El motivo admite hasta 500 caracteres' })
  motivoContingencia?: string;
}

class EjemplarPrestadoDto {
  @ApiProperty({ example: 'CEDIS-2026-000001' })
  codigo!: string;

  @ApiProperty({ example: 'Cálculo diferencial' })
  titulo!: string;
}

class LectorPrestamoDto {
  @ApiProperty({ example: 'Ana' })
  nombres!: string;

  @ApiProperty({ example: 'Quispe' })
  apellidos!: string;

  @ApiProperty({ example: '****8912', description: 'DNI enmascarado (RNF-02)' })
  dni!: string;
}

export class PrestamoResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: EstadoPrestamo, enumName: 'EstadoPrestamo' })
  estado!: EstadoPrestamo;

  @ApiProperty({ example: '2026-11-06', format: 'date' })
  fechaPrestamo!: string;

  @ApiProperty({
    example: '2026-11-11',
    format: 'date',
    description: 'Fecha del préstamo + 3 días hábiles (RN-01)',
  })
  fechaDevolucion!: string;

  @ApiProperty({ nullable: true, type: String })
  justificacion!: string | null;

  @ApiProperty({ type: EjemplarPrestadoDto })
  ejemplar!: EjemplarPrestadoDto;

  @ApiProperty({ type: LectorPrestamoDto })
  lector!: LectorPrestamoDto;

  @ApiProperty()
  creadoEn!: Date;
}

export class PrestamoActivoDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    enum: [EstadoPrestamo.VIGENTE, EstadoPrestamo.VENCIDO],
    enumName: 'EstadoPrestamo',
  })
  estado!: EstadoPrestamo;

  @ApiProperty({ example: '2026-11-06', format: 'date' })
  fechaPrestamo!: string;

  @ApiProperty({ example: '2026-11-11', format: 'date' })
  fechaDevolucion!: string;

  @ApiProperty({ type: EjemplarPrestadoDto })
  ejemplar!: EjemplarPrestadoDto;

  @ApiProperty({ type: LectorPrestamoDto })
  lector!: LectorPrestamoDto;

  @ApiProperty({ example: 0, description: 'Renovaciones hechas (RN-10)' })
  renovaciones!: number;

  @ApiProperty({
    description:
      'Se puede renovar ahora: vigente y sin agotar las renovaciones (RN-10)',
  })
  renovable!: boolean;
}

/** HU-005 · Resultado de registrar una devolución. */
export class DevolucionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: EstadoPrestamo, enumName: 'EstadoPrestamo' })
  estado!: EstadoPrestamo;

  @ApiProperty({ example: '2026-11-10', format: 'date' })
  fechaDevuelto!: string;

  @ApiProperty({
    description: 'La devolución fue posterior a la fecha pactada (RN-02)',
  })
  conAtraso!: boolean;

  @ApiProperty({ type: EjemplarPrestadoDto })
  ejemplar!: EjemplarPrestadoDto;
}

export class BuscarPrestamoActivoQueryDto {
  @ApiProperty({ example: 'CEDIS-2026-000001' })
  @Trim()
  @IsNotEmpty({ message: 'El código del ejemplar es obligatorio' })
  @IsString({ message: 'El código del ejemplar debe ser texto' })
  @MaxLength(20, {
    message: 'El código del ejemplar admite hasta 20 caracteres',
  })
  codigoEjemplar!: string;
}

/** RN-10 · Resultado de renovar un préstamo. */
export class RenovacionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: '2026-12-14', format: 'date' })
  fechaDevolucionAnterior!: string;

  @ApiProperty({
    example: '2026-12-17',
    format: 'date',
    description: 'Hoy + 3 días hábiles',
  })
  fechaDevolucion!: string;

  @ApiProperty({ example: 1 })
  renovaciones!: number;

  @ApiProperty({ type: EjemplarPrestadoDto })
  ejemplar!: EjemplarPrestadoDto;
}
