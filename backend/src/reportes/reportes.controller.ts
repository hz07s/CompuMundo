import { Controller, Get, Header, Query, StreamableFile } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { Rol } from '../usuarios/rol.enum';
import { MorosidadResponseDto } from './dto/morosidad.dto';
import { CONTENT_TYPE_XLSX, generarExcelMorosidad } from './exportadores/excel';
import { CONTENT_TYPE_PDF, generarPdfMorosidad } from './exportadores/pdf';
import { hoyEnLima } from '../prestamos/dias-habiles.service';
import { ReportesService } from './reportes.service';
import { ConsultarIndicadoresDto, IndicadoresDto } from './dto/indicadores.dto';
import { generarExcelIndicadores } from './exportadores/excel-indicadores';
import { IndicadoresService } from './indicadores.service';

@ApiTags('reportes')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sin token o token vencido' })
@ApiForbiddenResponse({ description: 'Rol sin acceso' })
@Roles(Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR)
@Controller('reportes')
export class ReportesController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly indicadores: IndicadoresService,
  ) {}

  @Get('indicadores')
  @ApiOperation({
    summary: 'Tablero de indicadores de la biblioteca (ADR-022)',
    description:
      'Préstamos por mes y día, obras y categorías más pedidas, tasa de devoluciones tardías, uso de la colección y lectores más activos (DNI enmascarado). El periodo filtra por la fecha del préstamo; por defecto, los últimos 6 meses.',
  })
  @ApiOkResponse({ type: IndicadoresDto })
  @ApiBadRequestResponse({
    description: 'Fechas inválidas, invertidas o periodo de más de dos años',
  })
  obtenerIndicadores(
    @Query() filtros: ConsultarIndicadoresDto,
  ): Promise<IndicadoresDto> {
    return this.indicadores.obtener(filtros);
  }

  @Get('indicadores.xlsx')
  @ApiOperation({
    summary: 'Exportar los indicadores a Excel',
    description:
      'Mismo contenido que GET /reportes/indicadores, una hoja por tema.',
  })
  @ApiProduces(CONTENT_TYPE_XLSX)
  @ApiOkResponse({ description: 'Archivo .xlsx' })
  @ApiBadRequestResponse({ description: 'Fechas inválidas' })
  async indicadoresExcel(
    @Query() filtros: ConsultarIndicadoresDto,
  ): Promise<StreamableFile> {
    const datos = await this.indicadores.obtener(filtros);
    return new StreamableFile(await generarExcelIndicadores(datos), {
      type: CONTENT_TYPE_XLSX,
      disposition: `attachment; filename="indicadores-${datos.desde}-a-${datos.hasta}.xlsx"`,
    });
  }

  @Get('morosidad')
  @ApiOperation({
    summary: 'Reporte de préstamos vencidos (HU-006)',
    description:
      'Marca los vencidos antes de consultar (RN-06b). DNI siempre enmascarado. Orden: más días de atraso primero.',
  })
  @ApiOkResponse({ type: MorosidadResponseDto })
  morosidad(): Promise<MorosidadResponseDto> {
    return this.reportes.morosidad();
  }

  @Get('morosidad.pdf')
  @ApiOperation({
    summary: 'Exportar el reporte de morosidad a PDF (HU-006 #3)',
    description: 'Mismo contenido que GET /reportes/morosidad.',
  })
  @ApiProduces(CONTENT_TYPE_PDF)
  @ApiOkResponse({ description: 'Archivo .pdf' })
  async morosidadPdf(): Promise<StreamableFile> {
    const archivo = await generarPdfMorosidad(await this.reportes.morosidad());
    return new StreamableFile(archivo, {
      type: CONTENT_TYPE_PDF,
      disposition: `attachment; filename="morosidad-${hoyEnLima()}.pdf"`,
    });
  }

  @Get('morosidad.xlsx')
  @Header('Content-Type', CONTENT_TYPE_XLSX)
  @ApiOperation({
    summary: 'Exportar el reporte de morosidad a Excel (HU-006 #2)',
    description: 'Mismo contenido que GET /reportes/morosidad.',
  })
  @ApiProduces(CONTENT_TYPE_XLSX)
  @ApiOkResponse({ description: 'Archivo .xlsx' })
  async morosidadExcel(): Promise<StreamableFile> {
    const archivo = await generarExcelMorosidad(
      await this.reportes.morosidad(),
    );
    return new StreamableFile(archivo, {
      type: CONTENT_TYPE_XLSX,
      disposition: `attachment; filename="morosidad-${hoyEnLima()}.xlsx"`,
    });
  }
}
