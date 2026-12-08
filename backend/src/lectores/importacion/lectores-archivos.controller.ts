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
  ApiConflictResponse,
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
import { UsuarioActual } from '../../auth/decorators/usuario-actual.decorator';
import {
  CUERPO_ARCHIVO,
  exigirArchivo,
  interceptorArchivo,
  type ArchivoSubido,
} from '../../common/importacion/archivo-subido';
import { CONTENT_TYPE_XLSX } from '../../common/utils/excel';
import { Rol } from '../../usuarios/rol.enum';
import {
  ResultadoImportacionLectoresDto,
  VistaPreviaLectoresDto,
} from './importacion-lectores.dto';
import { ImportacionLectoresService } from './importacion-lectores.service';

const SIN_ARCHIVO = 'Adjunte la nómina de lectores (.xlsx o .csv)';

/** ADR-022 · Carga masiva de lectores (nómina de matriculados del semestre). */
@ApiTags('lectores')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sin token o token vencido' })
@ApiForbiddenResponse({ description: 'Solo el Bibliotecario' })
@Roles(Rol.BIBLIOTECARIO)
@Controller('lectores/importacion')
export class LectoresArchivosController {
  constructor(private readonly importacion: ImportacionLectoresService) {}

  @Get('plantilla.xlsx')
  @ApiOperation({
    summary: 'Descargar la plantilla de lectores en Excel',
    description:
      'Columnas de la nómina, listas de categorías y escuelas en uso e instrucciones.',
  })
  @ApiProduces(CONTENT_TYPE_XLSX)
  @ApiOkResponse({ description: 'Archivo .xlsx' })
  async plantillaXlsx(): Promise<StreamableFile> {
    return new StreamableFile(await this.importacion.plantillaXlsx(), {
      type: CONTENT_TYPE_XLSX,
      disposition: 'attachment; filename="plantilla-lectores.xlsx"',
    });
  }

  @Get('plantilla.csv')
  @ApiOperation({ summary: 'Descargar la plantilla de lectores en CSV' })
  @ApiProduces('text/csv')
  @ApiOkResponse({ description: 'Archivo .csv (UTF-8, separado por ;)' })
  plantillaCsv(): StreamableFile {
    return new StreamableFile(this.importacion.plantillaCsv(), {
      type: 'text/csv; charset=utf-8',
      disposition: 'attachment; filename="plantilla-lectores.csv"',
    });
  }

  @Post('vista-previa')
  @UseInterceptors(interceptorArchivo)
  @ApiConsumes('multipart/form-data')
  @ApiBody(CUERPO_ARCHIVO)
  @ApiOperation({
    summary: 'Validar una nómina de lectores sin guardar nada',
    description:
      'Fila por fila: lector nuevo, ya registrado (se omite) o errores. Aplica las reglas del alta (HU-003) y RN-09 para menores. El DNI llega enmascarado.',
  })
  @ApiCreatedResponse({ type: VistaPreviaLectoresDto })
  @ApiBadRequestResponse({
    description: 'Sin archivo, formato no reconocido o faltan columnas',
  })
  @ApiPayloadTooLargeResponse({ description: 'El archivo supera 5 MB' })
  vistaPrevia(
    @UploadedFile() archivo?: ArchivoSubido,
  ): Promise<VistaPreviaLectoresDto> {
    return this.importacion.vistaPrevia(exigirArchivo(archivo, SIN_ARCHIVO));
  }

  @Post()
  @UseInterceptors(interceptorArchivo)
  @ApiConsumes('multipart/form-data')
  @ApiBody(CUERPO_ARCHIVO)
  @ApiOperation({
    summary: 'Importar lectores desde Excel o CSV',
    description:
      'Vuelve a validar el archivo y registra los lectores nuevos en una sola transacción; los ya registrados se omiten.',
  })
  @ApiCreatedResponse({ type: ResultadoImportacionLectoresDto })
  @ApiBadRequestResponse({
    description: 'Sin archivo, formato no reconocido o ningún lector nuevo',
  })
  @ApiConflictResponse({
    description: 'Otro usuario registró uno de los lectores mientras tanto',
  })
  @ApiPayloadTooLargeResponse({ description: 'El archivo supera 5 MB' })
  importar(
    @UsuarioActual() usuario: UsuarioAutenticado,
    @UploadedFile() archivo?: ArchivoSubido,
  ): Promise<ResultadoImportacionLectoresDto> {
    return this.importacion.importar(
      exigirArchivo(archivo, SIN_ARCHIVO),
      usuario,
    );
  }
}
