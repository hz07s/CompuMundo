import { ApiProperty } from '@nestjs/swagger';
import { CategoriaLector } from '../entities/lector.entity';

export enum AccionImportacionLector {
  /** Se registra el lector. */
  NUEVO = 'NUEVO',
  /** Ya hay un lector con ese DNI: se omite sin cambios. */
  EXISTENTE = 'EXISTENTE',
  /** Tiene errores: no se importa. */
  ERROR = 'ERROR',
}

export class FilaImportacionLectorDto {
  @ApiProperty({ example: 2 })
  fila!: number;

  @ApiProperty({
    enum: AccionImportacionLector,
    enumName: 'AccionImportacionLector',
  })
  accion!: AccionImportacionLector;

  @ApiProperty({ example: '****8912', description: 'DNI enmascarado (RNF-02)' })
  dni!: string;

  @ApiProperty({ example: 'Quispe Mamani' })
  apellidos!: string;

  @ApiProperty({ example: 'Ana María' })
  nombres!: string;

  @ApiProperty({ enum: CategoriaLector, nullable: true })
  categoria!: CategoriaLector | null;

  @ApiProperty({ example: '20231234', nullable: true, type: String })
  codigo!: string | null;

  @ApiProperty({ nullable: true, type: String })
  escuela!: string | null;

  @ApiProperty({ description: 'Menor de 18 años (RN-09)' })
  esMenor!: boolean;

  @ApiProperty({ type: [String] })
  errores!: string[];

  @ApiProperty({ type: [String] })
  avisos!: string[];
}

export class ResumenImportacionLectoresDto {
  @ApiProperty({ example: 120 })
  filas!: number;

  @ApiProperty({ example: 110 })
  nuevos!: number;

  @ApiProperty({ example: 8, description: 'Ya registrados: se omiten' })
  existentes!: number;

  @ApiProperty({ example: 2 })
  filasConError!: number;
}

export class VistaPreviaLectoresDto {
  @ApiProperty({ type: ResumenImportacionLectoresDto })
  resumen!: ResumenImportacionLectoresDto;

  @ApiProperty({ type: [FilaImportacionLectorDto] })
  filas!: FilaImportacionLectorDto[];
}

export class ResultadoImportacionLectoresDto {
  @ApiProperty({ type: ResumenImportacionLectoresDto })
  resumen!: ResumenImportacionLectoresDto;

  @ApiProperty({ example: 110, description: 'Lectores registrados' })
  registrados!: number;
}
