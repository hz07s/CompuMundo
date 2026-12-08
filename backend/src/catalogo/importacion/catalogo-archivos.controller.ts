import {
  Controller,
  Get,
  Post,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../../auth/auth.types';
import { Roles } from '../../auth/decorators/roles.decorator';
import {
  CUERPO_ARCHIVO,
  exigirArchivo,
  interceptorArchivo,
  type ArchivoSubido,
} from '../../common/importacion/archivo-subido';
import { UsuarioActual } from '../../auth/decorators/usuario-actual.decorator';
import { hoyEnLima } from '../../prestamos/dias-habiles.service';
import { CONTENT_TYPE_XLSX } from '../../common/utils/excel';
import { Rol } from '../../usuarios/rol.enum';
import { generarExcelCatalogo } from '../exportacion-catalogo';
import { ObrasService } from '../obras.service';
import { ImportacionCatalogoService } from './importacion-catalogo.service';
import {
  ResultadoImportacionDto,
  VistaPreviaImportacionDto,
} from './importacion.dto';
import { generarPlantillaCsv, generarPlantillaXlsx } from './plantilla';

@ApiTags('catalogo')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sin token o token vencido' })
@ApiForbiddenResponse({ description: 'Rol sin acceso' })
@Roles(Rol.BIBLIOTECARIO)
@Controller('catalogo')
export class CatalogoArchivosController {
  constructor(
    private readonly importacion: ImportacionCatalogoService,
    private readonly obras: ObrasService,
  ) {}

  @Get('importacion/plantilla.xlsx')
  @ApiOperation({
    summary: 'Descargar la plantilla de carga masiva en Excel',
    description:
      'Incluye la lista de categorías en uso, validaciones y una hoja de instrucciones.',
  })
  @ApiProduces(CONTENT_TYPE_XLSX)
  @ApiOkResponse({ description: 'Archivo .xlsx' })
  async plantillaXlsx(): Promise<StreamableFile> {
    const archivo = await generarPlantillaXlsx(await this.obras.categorias());
    return new StreamableFile(archivo, {
      type: CONTENT_TYPE_XLSX,
      disposition: 'attachment; filename="plantilla-catalogo.xlsx"',
    });
  }

  @Get('importacion/plantilla.csv')
  @ApiOperation({ summary: 'Descargar la plantilla de carga masiva en CSV' })
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'Archivo .csv (UTF-8, separado por ;)' })
  plantillaCsv(): StreamableFile {
    return new StreamableFile(generarPlantillaCsv(), {
      type: 'text/csv; charset=utf-8',
      disposition: 'attachment; filename="plantilla-catalogo.csv"',
    });
  }

  @Post('importacion/vista-previa')
  @UseInterceptors(interceptorArchivo)
  @ApiConsumes('multipart/form-data')
  @ApiBody(CUERPO_ARCHIVO)
  @ApiOperation({
    summary: 'Validar un archivo del catálogo sin guardar nada',
    description:
      'Devuelve, fila por fila, si la obra es nueva, si ya existe (se le agregan ejemplares) o qué errores tiene.',
  })
  @ApiCreatedResponse({ type: VistaPreviaImportacionDto })
  @ApiBadRequestResponse({
    description: 'Sin archivo, formato no reconocido o faltan columnas',
  })
  @ApiPayloadTooLargeResponse({ description: 'El archivo supera 5 MB' })
  vistaPrevia(
    @UploadedFile() archivo?: ArchivoSubido,
  ): Promise<VistaPreviaImportacionDto> {
    return this.importacion.vistaPrevia(exigirArchivo(archivo));
  }

  @Post('importacion')
  @UseInterceptors(interceptorArchivo)
  @ApiConsumes('multipart/form-data')
  @ApiBody(CUERPO_ARCHIVO)
  @ApiOperation({
    summary: 'Importar el catálogo desde Excel o CSV',
    description:
      'Vuelve a validar el archivo y guarda las filas válidas en una sola transacción. Devuelve los códigos generados por obra.',
  })
  @ApiCreatedResponse({ type: ResultadoImportacionDto })
  @ApiBadRequestResponse({
    description: 'Sin archivo, formato no reconocido o ninguna fila válida',
  })
  @ApiPayloadTooLargeResponse({ description: 'El archivo supera 5 MB' })
  importar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @UploadedFile() archivo?: ArchivoSubido,
  ): Promise<ResultadoImportacionDto> {
    return this.importacion.importar(exigirArchivo(archivo), usuario);
  }

  @Get('exportacion.xlsx')
  @ApiOperation({
    summary: 'Exportar el catálogo a Excel',
    description:
      'Hoja «Obras» con disponibilidad y hoja «Ejemplares» para el inventario de estantes.',
  })
  @ApiProduces(CONTENT_TYPE_XLSX)
  @ApiOkResponse({ description: 'Archivo .xlsx' })
  async exportar(): Promise<StreamableFile> {
    const { obras, ejemplares } = await this.obras.datosExportacion();
    return new StreamableFile(await generarExcelCatalogo(obras, ejemplares), {
      type: CONTENT_TYPE_XLSX,
      disposition: `attachment; filename="catalogo-${hoyEnLima()}.xlsx"`,
    });
  }
}
