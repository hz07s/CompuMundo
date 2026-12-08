import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../auth/auth.types';
import { Roles } from '../auth/decorators/roles.decorator';
import { UsuarioActual } from '../auth/decorators/usuario-actual.decorator';
import { CONTENT_TYPE_XLSX } from '../common/utils/excel';
import { Rol } from '../usuarios/rol.enum';
import { ConsultaPrestamosService } from './consulta-prestamos.service';
import {
  ConsultarPrestamosDto,
  PrestamosPaginadosDto,
} from './dto/consultar-prestamos.dto';
import {
  BuscarPrestamoActivoQueryDto,
  CrearPrestamoDto,
  DevolucionResponseDto,
  PrestamoActivoDto,
  PrestamoResponseDto,
  RegistrarDevolucionDto,
  RenovacionResponseDto,
} from './dto/prestamo.dto';
import { hoyEnLima } from './dias-habiles.service';
import { generarExcelHistorial } from './exportacion-historial';
import { PrestamosService } from './prestamos.service';

@ApiTags('prestamos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sin token o token vencido' })
@Roles(Rol.BIBLIOTECARIO)
@Controller('prestamos')
export class PrestamosController {
  constructor(
    private readonly prestamos: PrestamosService,
    private readonly consulta: ConsultaPrestamosService,
  ) {}

  @Get('exportacion.xlsx')
  @Roles(Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Exportar el historial filtrado a Excel (HU-008)',
    description:
      'Mismos filtros que GET /prestamos (sin paginación). DNI enmascarado.',
  })
  @ApiProduces(CONTENT_TYPE_XLSX)
  @ApiOkResponse({ description: 'Archivo .xlsx' })
  @ApiBadRequestResponse({ description: 'Filtros inválidos' })
  async exportar(
    @Query() filtros: ConsultarPrestamosDto,
  ): Promise<StreamableFile> {
    const filas = await this.consulta.exportar(filtros);
    return new StreamableFile(await generarExcelHistorial(filas), {
      type: CONTENT_TYPE_XLSX,
      disposition: `attachment; filename="prestamos-${hoyEnLima()}.xlsx"`,
    });
  }

  @Get()
  @Roles(Rol.BIBLIOTECARIO, Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Consultar y filtrar préstamos (HU-008)',
    description:
      'Historial de préstamos, más recientes primero, paginado. Filtros: estado, rango de fechas del préstamo (`desde`/`hasta`, incluidas) y `q` (código del ejemplar, título, nombre del lector o últimos 4 dígitos del DNI). Marca antes los vencidos para que el estado esté al día. El DNI sale enmascarado.',
  })
  @ApiOkResponse({ type: PrestamosPaginadosDto })
  @ApiBadRequestResponse({
    description: 'Filtros inválidos o fecha final anterior a la inicial',
  })
  @ApiForbiddenResponse({ description: 'Rol sin permiso' })
  consultar(
    @Query() query: ConsultarPrestamosDto,
  ): Promise<PrestamosPaginadosDto> {
    return this.consulta.consultar(query);
  }

  @Post()
  @ApiOperation({
    summary: 'Registrar un préstamo',
    description:
      'Valida el ejemplar (disponible), el lector (registrado), RN-08 (un solo préstamo activo) y RN-02 (morosidad: advertencia con justificación o bloqueo). Calcula la fecha de devolución (3 días hábiles, RN-01), deja el ejemplar como prestado y guarda al usuario responsable. Con fechaPrestamo y motivoContingencia registra un préstamo anotado en la planilla de contingencia (R-07, hasta 7 días atrás).',
  })
  @ApiCreatedResponse({ type: PrestamoResponseDto })
  @ApiBadRequestResponse({
    description:
      'Datos inválidos, o falta la justificación escrita cuando hay advertencia por morosidad (RN-02)',
  })
  @ApiNotFoundResponse({
    description: 'El ejemplar o el lector no están registrados',
  })
  @ApiConflictResponse({
    description:
      'Ejemplar no disponible, lector con un préstamo activo (RN-08) o bloqueado por morosidad (RN-02)',
  })
  registrar(
    @Body() dto: CrearPrestamoDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<PrestamoResponseDto> {
    return this.prestamos.registrar(dto, usuario);
  }

  @Get('activo')
  @ApiOperation({
    summary: 'Buscar el préstamo activo de un ejemplar',
    description:
      'Por el código del ejemplar (HU-005). Devuelve el préstamo Vigente o Vencido con la obra y el lector (DNI enmascarado).',
  })
  @ApiOkResponse({ type: PrestamoActivoDto })
  @ApiBadRequestResponse({ description: 'Falta el código del ejemplar' })
  @ApiForbiddenResponse({ description: 'Solo el Bibliotecario' })
  @ApiNotFoundResponse({
    description: 'El ejemplar no tiene un préstamo activo',
  })
  buscarActivo(
    @Query() query: BuscarPrestamoActivoQueryDto,
  ): Promise<PrestamoActivoDto> {
    return this.prestamos.buscarActivoPorEjemplar(query.codigoEjemplar);
  }

  @Patch(':id/devolucion')
  @ApiOperation({
    summary: 'Registrar la devolución de un préstamo',
    description:
      'HU-005: el préstamo pasa a Devuelto con la fecha real, el ejemplar vuelve a estar disponible y se guarda el usuario responsable. Cuerpo opcional para el registro diferido por contingencia (R-07): fecha anotada en la planilla, hasta 7 días atrás, y motivo.',
  })
  @ApiOkResponse({ type: DevolucionResponseDto })
  @ApiBadRequestResponse({
    description:
      'Identificador inválido, o fecha diferida fuera de rango o sin motivo',
  })
  @ApiForbiddenResponse({ description: 'Solo el Bibliotecario' })
  @ApiNotFoundResponse({ description: 'El préstamo no existe' })
  @ApiConflictResponse({ description: 'El préstamo ya fue devuelto' })
  devolver(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
    @Body() dto: RegistrarDevolucionDto = {},
  ): Promise<DevolucionResponseDto> {
    return this.prestamos.registrarDevolucion(id, usuario, new Date(), dto);
  }

  @Patch(':id/renovacion')
  @ApiOperation({
    summary: 'Renovar un préstamo (RN-10)',
    description:
      'Extiende el plazo a hoy + 3 días hábiles. Solo préstamos vigentes (no vencidos), una vez por préstamo y si el lector no está bloqueado por morosidad.',
  })
  @ApiOkResponse({ type: RenovacionResponseDto })
  @ApiBadRequestResponse({ description: 'Identificador inválido' })
  @ApiForbiddenResponse({ description: 'Solo el Bibliotecario' })
  @ApiNotFoundResponse({ description: 'El préstamo no existe' })
  @ApiConflictResponse({
    description:
      'Devuelto, vencido, sin renovaciones disponibles, lector bloqueado o la renovación aún no amplía el plazo',
  })
  renovar(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<RenovacionResponseDto> {
    return this.prestamos.renovar(id, usuario);
  }
}
