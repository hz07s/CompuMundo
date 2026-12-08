import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../auth/auth.types';
import { Roles } from '../auth/decorators/roles.decorator';
import { UsuarioActual } from '../auth/decorators/usuario-actual.decorator';
import { Rol } from '../usuarios/rol.enum';
import { ActualizarLectorDto } from './dto/actualizar-lector.dto';
import {
  ConsultarLectoresDto,
  LectoresPaginadosDto,
} from './dto/consultar-lectores.dto';
import { CrearLectorDto } from './dto/crear-lector.dto';
import { LectorResponseDto } from './dto/lector-response.dto';
import {
  LectorVerificacionDto,
  VerificarLectorDto,
} from './dto/verificar-lector.dto';
import { LectoresService } from './lectores.service';

@ApiTags('lectores')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sin token o token vencido' })
@ApiForbiddenResponse({ description: 'El rol no puede usar esta operación' })
@Roles(Rol.BIBLIOTECARIO)
@Controller('lectores')
export class LectoresController {
  constructor(private readonly lectores: LectoresService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar un lector',
    description:
      'Valida el DNI (8 dígitos) y que no exista ya. Si el lector es menor de 18 años exige DNI y nombre del apoderado y su consentimiento firmado (RN-09). La respuesta devuelve el DNI enmascarado.',
  })
  @ApiCreatedResponse({ type: LectorResponseDto })
  @ApiBadRequestResponse({
    description:
      'Campos faltantes o inválidos, DNI con formato incorrecto o menor sin apoderado; agrupados por campo en `errors`',
  })
  @ApiConflictResponse({ description: 'El DNI ya está registrado' })
  crear(
    @Body() dto: CrearLectorDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<LectorResponseDto> {
    return this.lectores.crear(dto, usuario);
  }

  @Get('escuelas')
  @Roles(Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Escuelas profesionales en uso',
    description: 'Para sugerirlas al registrar un lector (ADR-022).',
  })
  @ApiOkResponse({ type: [String] })
  escuelas(): Promise<string[]> {
    return this.lectores.escuelas();
  }

  @Get()
  @Roles(Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Consultar y filtrar lectores (HU-009)',
    description:
      'Lectores activos ordenados por apellidos, paginados. `q` busca por nombres o apellidos (sin distinguir mayúsculas ni tildes), por el DNI completo o por sus últimos 4 dígitos. El DNI se devuelve siempre enmascarado (RNF-02).',
  })
  @ApiOkResponse({ type: LectoresPaginadosDto })
  @ApiBadRequestResponse({ description: 'Filtros o paginación inválidos' })
  listar(@Query() query: ConsultarLectoresDto): Promise<LectoresPaginadosDto> {
    return this.lectores.listar(query);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Editar un lector (HU-011)',
    description:
      'Cambia solo los campos enviados y vuelve a validar las reglas del alta sobre el resultado (DNI, fecha de nacimiento, apoderado y consentimiento si es menor, RN-09). Guarda al usuario responsable y la fecha de la modificación (RF-16).',
  })
  @ApiOkResponse({ type: LectorResponseDto })
  @ApiBadRequestResponse({
    description:
      'Identificador o datos inválidos; agrupados por campo en `errors`',
  })
  @ApiNotFoundResponse({ description: 'El lector no existe' })
  @ApiConflictResponse({ description: 'El nuevo DNI ya está registrado' })
  actualizar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ActualizarLectorDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<LectorResponseDto> {
    return this.lectores.actualizar(id, dto, usuario);
  }

  @Post('verificacion')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Roles(Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Verificación presencial: datos del lector con el DNI completo',
    description:
      'Único contexto donde el DNI se devuelve completo (RNF-02), para el Bibliotecario y el Administrador. El DNI viaja en el cuerpo para no quedar en la URL ni en los logs. El DNI del apoderado sigue enmascarado.',
  })
  @ApiOkResponse({ type: LectorVerificacionDto })
  @ApiBadRequestResponse({
    description: 'Sin DNI ni código, o DNI con formato inválido',
  })
  @ApiNotFoundResponse({ description: 'El lector no está registrado' })
  verificar(@Body() dto: VerificarLectorDto): Promise<LectorVerificacionDto> {
    return this.lectores.verificar(dto);
  }
}
