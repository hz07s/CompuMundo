import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export enum AccionImportacion {
  /** Se crea la obra con sus ejemplares. */
  NUEVA = 'NUEVA',
  /** La obra ya está en el catálogo: solo se agregan ejemplares. */
  EXISTENTE = 'EXISTENTE',
  /** Repite una fila anterior del archivo: sus ejemplares se suman a esa obra. */
  REPETIDA = 'REPETIDA',
  /** Tiene errores: no se importa. */
  ERROR = 'ERROR',
}

export class FilaImportacionDto {
  @ApiProperty({ example: 2, description: 'Número de fila en el archivo' })
  fila!: number;

  @ApiProperty({ enum: AccionImportacion, enumName: 'AccionImportacion' })
  accion!: AccionImportacion;

  @ApiProperty({ example: 'Los ríos profundos' })
  titulo!: string;

  @ApiProperty({ type: [String], example: ['José María Arguedas'] })
  autores!: string[];

  @ApiProperty({ example: 'Literatura peruana' })
  categoria!: string;

  @ApiProperty({ example: '2011-01-01', description: 'Vacía si no es válida' })
  fechaPublicacion!: string;

  @ApiProperty({ nullable: true, type: Number, example: 2011 })
  anioEdicion!: number | null;

  @ApiProperty({ nullable: true, type: Number, example: null })
  volumen!: number | null;

  @ApiProperty({ example: 3 })
  cantidad!: number;

  @ApiPropertyOptional({
    description: 'Fila del archivo a la que se suma (accion REPETIDA)',
  })
  filaOriginal?: number;

  @ApiProperty({
    type: [String],
    example: [
      'Fecha de publicación: La fecha de publicación no puede ser posterior a hoy',
    ],
  })
  errores!: string[];

  @ApiProperty({
    type: [String],
    example: ['Año de edición tomado del año de publicación'],
  })
  avisos!: string[];
}

export class ResumenImportacionDto {
  @ApiProperty({ example: 120 })
  filas!: number;

  @ApiProperty({ example: 117 })
  filasValidas!: number;

  @ApiProperty({ example: 3 })
  filasConError!: number;

  @ApiProperty({ example: 100, description: 'Obras que se crearán' })
  obrasNuevas!: number;

  @ApiProperty({
    example: 15,
    description: 'Obras del catálogo que recibirán más ejemplares',
  })
  obrasExistentes!: number;

  @ApiProperty({ example: 260, description: 'Ejemplares que se crearán' })
  ejemplares!: number;
}

export class VistaPreviaImportacionDto {
  @ApiProperty({ type: ResumenImportacionDto })
  resumen!: ResumenImportacionDto;

  @ApiProperty({ type: [FilaImportacionDto] })
  filas!: FilaImportacionDto[];
}

export class ObraImportadaDto {
  @ApiProperty({ format: 'uuid' })
  obraId!: string;

  @ApiProperty({ example: 'Los ríos profundos' })
  titulo!: string;

  @ApiProperty({ nullable: true, type: Number })
  volumen!: number | null;

  @ApiProperty({ example: false, description: 'true si la obra ya existía' })
  existente!: boolean;

  @ApiProperty({ type: [String], example: ['CEDIS-2026-000101'] })
  codigos!: string[];
}

export class ResultadoImportacionDto {
  @ApiProperty({ type: ResumenImportacionDto })
  resumen!: ResumenImportacionDto;

  @ApiProperty({ type: [ObraImportadaDto] })
  obras!: ObraImportadaDto[];
}
