import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsISO8601, IsOptional, Matches } from 'class-validator';
import { CategoriaLector } from '../../lectores/entities/lector.entity';

const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Periodo del tablero: fecha del préstamo entre `desde` y `hasta` (incluidas). */
export class ConsultarIndicadoresDto {
  @ApiPropertyOptional({
    example: '2026-08-17',
    format: 'date',
    description: 'Por defecto, el primer día del mes de hace 5 meses',
  })
  @IsOptional()
  @Matches(FORMATO_FECHA, {
    message: 'La fecha inicial debe tener el formato AAAA-MM-DD',
  })
  @IsISO8601(
    { strict: true },
    { message: 'La fecha inicial no es una fecha válida' },
  )
  desde?: string;

  @ApiPropertyOptional({
    example: '2026-12-18',
    format: 'date',
    description: 'Por defecto, hoy',
  })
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

export class KpisDto {
  @ApiProperty({ example: 412, description: 'Préstamos del periodo' })
  prestamos!: number;

  @ApiProperty({ example: 96, description: 'Lectores distintos atendidos' })
  lectoresAtendidos!: number;

  @ApiProperty({
    example: 398,
    description: 'Préstamos del periodo ya devueltos',
  })
  devueltos!: number;

  @ApiProperty({ example: 41, description: 'De ellos, devueltos con atraso' })
  devueltosConAtraso!: number;

  @ApiProperty({
    example: 10.3,
    nullable: true,
    type: Number,
    description: 'Porcentaje de devoluciones tardías (null sin devoluciones)',
  })
  tasaAtraso!: number | null;

  @ApiProperty({ example: 2.6, nullable: true, type: Number })
  promedioDiasPrestamo!: number | null;

  @ApiProperty({ example: 18, description: 'Préstamos renovados (RN-10)' })
  renovados!: number;

  @ApiProperty({ example: 7, description: 'Préstamos activos hoy' })
  activosHoy!: number;

  @ApiProperty({ example: 2, description: 'Préstamos vencidos hoy' })
  vencidosHoy!: number;

  @ApiProperty({
    example: 36.4,
    nullable: true,
    type: Number,
    description: 'Ejemplares activos que salieron al menos una vez (%)',
  })
  usoColeccion!: number | null;
}

export class MesIndicadorDto {
  @ApiProperty({ example: '2026-09' })
  mes!: string;

  @ApiProperty({ example: 84 })
  prestamos!: number;

  @ApiProperty({ example: 80 })
  devueltos!: number;

  @ApiProperty({ example: 9 })
  conAtraso!: number;
}

export class ObraIndicadorDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Clean Code' })
  titulo!: string;

  @ApiProperty({ example: 'Robert C. Martin' })
  autores!: string;

  @ApiProperty({ example: 'Ingeniería de software' })
  categoria!: string;

  @ApiProperty({ example: 21 })
  prestamos!: number;

  @ApiProperty({ example: 3, description: 'Ejemplares activos' })
  ejemplares!: number;
}

export class CategoriaIndicadorDto {
  @ApiProperty({ example: 'Bases de datos' })
  categoria!: string;

  @ApiProperty({ example: 57 })
  prestamos!: number;
}

export class LectorIndicadorDto {
  @ApiProperty({ example: 'Ana Quispe Mamani' })
  nombre!: string;

  @ApiProperty({ example: '****8912', description: 'Siempre enmascarado' })
  dni!: string;

  @ApiProperty({ example: '20231234', nullable: true, type: String })
  codigo!: string | null;

  @ApiProperty({ enum: CategoriaLector, enumName: 'CategoriaLector' })
  categoria!: CategoriaLector;

  @ApiProperty({ example: 9 })
  prestamos!: number;

  @ApiProperty({ example: 1 })
  conAtraso!: number;
}

export class DiaIndicadorDto {
  @ApiProperty({ example: 1, description: 'ISO: 1 = lunes … 7 = domingo' })
  dia!: number;

  @ApiProperty({ example: 92 })
  prestamos!: number;
}

export class IndicadoresDto {
  @ApiProperty({ example: '2026-07-01', format: 'date' })
  desde!: string;

  @ApiProperty({ example: '2026-12-08', format: 'date' })
  hasta!: string;

  @ApiProperty({ description: 'Marca temporal de generación (ISO 8601)' })
  generadoEn!: string;

  @ApiProperty({ type: KpisDto })
  kpis!: KpisDto;

  @ApiProperty({
    type: [MesIndicadorDto],
    description: 'Todos los meses del periodo, también los vacíos',
  })
  porMes!: MesIndicadorDto[];

  @ApiProperty({ type: [DiaIndicadorDto] })
  porDiaSemana!: DiaIndicadorDto[];

  @ApiProperty({
    type: [ObraIndicadorDto],
    description: 'Las 10 más prestadas',
  })
  obrasMasPedidas!: ObraIndicadorDto[];

  @ApiProperty({ type: [CategoriaIndicadorDto] })
  porCategoriaObra!: CategoriaIndicadorDto[];

  @ApiProperty({ type: [CategoriaIndicadorDto] })
  porCategoriaLector!: CategoriaIndicadorDto[];

  @ApiProperty({
    type: [LectorIndicadorDto],
    description: 'Los 10 con más préstamos',
  })
  lectoresMasActivos!: LectorIndicadorDto[];
}
