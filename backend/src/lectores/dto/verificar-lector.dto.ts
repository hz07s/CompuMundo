import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';
import { EstadoMorosidad } from '../../prestamos/morosidad.service';
import { CategoriaLector } from '../entities/lector.entity';

/**
 * DNI o código universitario a verificar (ADR-022). Viaja en el cuerpo, no en
 * la URL, para que no quede en logs de acceso. Se envía uno de los dos.
 */
export class VerificarLectorDto {
  @ApiPropertyOptional({
    example: '12345678',
    description:
      '8 dígitos. Si no hay un lector con ese DNI, se busca como código universitario (el CUI también tiene 8 dígitos).',
  })
  @Trim()
  @ValidateIf((o: VerificarLectorDto) => !o.codigo)
  @IsNotEmpty({ message: 'Indique el DNI o el código universitario' })
  @IsString({ message: 'El DNI debe ser texto' })
  @MaxLength(20, { message: 'El DNI no tiene un formato válido' })
  dni?: string;

  @ApiPropertyOptional({
    example: '20231234',
    description: 'Código universitario',
  })
  @Trim()
  @IsOptional()
  @IsString({ message: 'El código debe ser texto' })
  @MaxLength(20, { message: 'El código admite hasta 20 caracteres' })
  codigo?: string;
}

/** Estado de RN-02 para el lector (advertencia o bloqueo por devoluciones tardías). */
export class MorosidadDto {
  @ApiProperty({ enum: EstadoMorosidad, enumName: 'EstadoMorosidad' })
  estado!: EstadoMorosidad;

  @ApiProperty({ example: 1, description: 'Devoluciones tardías consecutivas' })
  devolucionesTardias!: number;

  @ApiProperty({ nullable: true, type: String })
  mensaje!: string | null;
}

/**
 * Lector en la pantalla de verificación presencial del préstamo (RNF-02):
 * único contexto donde el DNI se muestra completo.
 */
export class LectorVerificacionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({
    example: '45678912',
    description: 'DNI completo: solo en la verificación presencial',
  })
  dni!: string;

  @ApiProperty({ example: '20231234', nullable: true, type: String })
  codigo!: string | null;

  @ApiProperty({
    example: 'Ingeniería de Sistemas',
    nullable: true,
    type: String,
  })
  escuela!: string | null;

  @ApiProperty({ example: 'Ana María' })
  nombres!: string;

  @ApiProperty({ example: 'Quispe Mamani' })
  apellidos!: string;

  @ApiProperty({ enum: CategoriaLector, enumName: 'CategoriaLector' })
  categoria!: CategoriaLector;

  @ApiProperty({ description: 'Menor de 18 años' })
  esMenor!: boolean;

  @ApiProperty({ example: 'Rosa Mamani', nullable: true, type: String })
  apoderadoNombre!: string | null;

  @ApiProperty({
    example: '****4321',
    nullable: true,
    type: String,
    description: 'El DNI del apoderado siempre se muestra enmascarado',
  })
  apoderadoDni!: string | null;

  @ApiProperty()
  activo!: boolean;

  @ApiProperty({ description: 'Tiene un préstamo Vigente o Vencido (RN-08)' })
  tienePrestamoActivo!: boolean;

  @ApiProperty({ type: MorosidadDto })
  morosidad!: MorosidadDto;
}
