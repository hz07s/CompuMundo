import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';
import { CategoriaLector } from '../entities/lector.entity';

/** Código universitario o institucional: letras, dígitos y guion (ADR-022). */
export const CODIGO_LECTOR = /^[A-Za-z0-9-]{4,20}$/;

/** Letras (con tildes y ñ), espacios, apóstrofo, punto y guion. */
export const NOMBRE_PERSONA = /^[\p{L}][\p{L}\p{M} '.-]*$/u;
const MENSAJE_NOMBRE = 'solo admite letras, espacios, apóstrofos y guiones';

/**
 * Datos de alta de un lector (HU-003). El formato del DNI lo comprueba
 * IDniValidator en el servicio, no el DTO (RNF-11).
 */
export class CrearLectorDto {
  @ApiProperty({ example: '12345678', description: '8 dígitos numéricos' })
  @Trim()
  @IsNotEmpty({ message: 'El DNI es obligatorio' })
  @IsString({ message: 'El DNI debe ser texto' })
  @MaxLength(20, { message: 'El DNI no tiene un formato válido' })
  dni!: string;

  @ApiProperty({ example: 'Ana María', maxLength: 100 })
  @Trim()
  @IsNotEmpty({ message: 'Los nombres son obligatorios' })
  @IsString({ message: 'Los nombres deben ser texto' })
  @MaxLength(100, { message: 'Los nombres admiten hasta 100 caracteres' })
  @Matches(NOMBRE_PERSONA, { message: `El nombre ${MENSAJE_NOMBRE}` })
  nombres!: string;

  @ApiProperty({ example: 'Quispe Mamani', maxLength: 100 })
  @Trim()
  @IsNotEmpty({ message: 'Los apellidos son obligatorios' })
  @IsString({ message: 'Los apellidos deben ser texto' })
  @MaxLength(100, { message: 'Los apellidos admiten hasta 100 caracteres' })
  @Matches(NOMBRE_PERSONA, { message: `El apellido ${MENSAJE_NOMBRE}` })
  apellidos!: string;

  @ApiPropertyOptional({
    example: '20231234',
    description:
      'Código universitario (CUI) o institucional; único. Opcional (ADR-022).',
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'El código debe ser texto' })
  @Matches(CODIGO_LECTOR, {
    message: 'El código debe tener de 4 a 20 letras, dígitos o guiones',
  })
  codigo?: string;

  @ApiPropertyOptional({
    example: 'Ingeniería de Sistemas',
    maxLength: 100,
    description: 'Escuela profesional o dependencia (ADR-022)',
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'La escuela debe ser texto' })
  @MaxLength(100, { message: 'La escuela admite hasta 100 caracteres' })
  escuela?: string;

  @ApiProperty({ enum: CategoriaLector, enumName: 'CategoriaLector' })
  @IsNotEmpty({ message: 'La categoría es obligatoria' })
  @IsEnum(CategoriaLector, {
    message: `La categoría debe ser una de: ${Object.values(CategoriaLector).join(', ')}`,
  })
  categoria!: CategoriaLector;

  @ApiProperty({ example: '2000-05-10', format: 'date' })
  @IsNotEmpty({ message: 'La fecha de nacimiento es obligatoria' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha de nacimiento debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'La fecha de nacimiento no es una fecha válida' },
  )
  fechaNacimiento!: string;

  @ApiPropertyOptional({
    example: '87654321',
    description: 'Obligatorio si el lector es menor de 18 años (RN-09)',
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'El DNI del apoderado debe ser texto' })
  @MaxLength(20, { message: 'El DNI del apoderado no tiene un formato válido' })
  apoderadoDni?: string;

  @ApiPropertyOptional({ example: 'Rosa Mamani', maxLength: 200 })
  @Trim()
  @IsOptional()
  @IsString({ message: 'El nombre del apoderado debe ser texto' })
  @MaxLength(200, {
    message: 'El nombre del apoderado admite hasta 200 caracteres',
  })
  @Matches(NOMBRE_PERSONA, {
    message: `El nombre del apoderado ${MENSAJE_NOMBRE}`,
  })
  apoderadoNombre?: string;

  @ApiPropertyOptional({
    description: 'Consentimiento firmado recibido (menores de edad)',
  })
  @IsOptional()
  @IsBoolean({ message: 'El consentimiento debe ser verdadero o falso' })
  consentimientoApoderado?: boolean;
}
