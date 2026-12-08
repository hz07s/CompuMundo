import {
  Body,
  Controller,
  Get,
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
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { UsuarioAutenticado } from '../auth/auth.types';
import { UsuarioActual } from '../auth/decorators/usuario-actual.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { Rol } from '../usuarios/rol.enum';
import { ActualizarObraDto } from './dto/actualizar-obra.dto';
import { ConsultarObrasDto } from './dto/consultar-obras.dto';
import { CantidadEjemplaresDto, CrearObraDto } from './dto/crear-obra.dto';
import { ObraDetalleDto, ObrasPaginadasDto } from './dto/obra-response.dto';
import { ObrasService } from './obras.service';

@ApiTags('obras')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sin token o token vencido' })
@Roles(Rol.BIBLIOTECARIO)
@Controller('obras')
export class ObrasController {
  constructor(private readonly obras: ObrasService) {}

  @Post()
  @ApiOperation({
    summary: 'Registrar una obra con sus ejemplares',
    description:
      'Crea la obra y N ejemplares en una transacción. Cada ejemplar recibe un código CEDIS-AAAA-NNNNNN.',
  })
  @ApiCreatedResponse({ type: ObraDetalleDto })
  @ApiBadRequestResponse({
    description:
      'Campos faltantes o inválidos, agrupados por campo en `errors`',
  })
  crear(
    @Body() dto: CrearObraDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ObraDetalleDto> {
    return this.obras.crear(dto, usuario);
  }

  @Post(':id/ejemplares')
  @ApiOperation({ summary: 'Agregar ejemplares a una obra existente' })
  @ApiCreatedResponse({ type: ObraDetalleDto })
  @ApiBadRequestResponse({ description: 'Cantidad inválida' })
  @ApiNotFoundResponse({ description: 'La obra no existe o está dada de baja' })
  agregarEjemplares(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CantidadEjemplaresDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ObraDetalleDto> {
    return this.obras.agregarEjemplares(id, dto, usuario);
  }

  @Patch(':id/ejemplares/:ejemplarId/baja')
  @ApiOperation({
    summary: 'Dar de baja un ejemplar perdido o deteriorado (RNF-07)',
    description:
      'Baja lógica: el ejemplar deja de prestarse pero su historial se conserva.',
  })
  @ApiOkResponse({ type: ObraDetalleDto })
  @ApiNotFoundResponse({
    description: 'El ejemplar no existe o ya fue dado de baja',
  })
  @ApiConflictResponse({ description: 'El ejemplar está prestado' })
  darDeBajaEjemplar(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('ejemplarId', ParseUUIDPipe) ejemplarId: string,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ObraDetalleDto> {
    return this.obras.darDeBajaEjemplar(id, ejemplarId, usuario);
  }

  @Get()
  @ApiOperation({
    summary: 'Listar y buscar obras (paginado, más recientes primero)',
    description:
      'q busca en título, autores, categoría y código de ejemplar, sin distinguir tildes ni mayúsculas.',
  })
  @ApiOkResponse({ type: ObrasPaginadasDto })
  @ApiBadRequestResponse({ description: 'Parámetros inválidos' })
  listar(@Query() query: ConsultarObrasDto): Promise<ObrasPaginadasDto> {
    return this.obras.listar(query);
  }

  @Get('categorias')
  @ApiOperation({ summary: 'Categorías en uso en el catálogo' })
  @ApiOkResponse({ type: [String] })
  categorias(): Promise<string[]> {
    return this.obras.categorias();
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Corregir los datos de una obra',
    description:
      'Solo cambian los campos enviados. Los ejemplares no se tocan.',
  })
  @ApiOkResponse({ type: ObraDetalleDto })
  @ApiBadRequestResponse({
    description: 'Campos inválidos, agrupados por campo',
  })
  @ApiNotFoundResponse({ description: 'La obra no existe o está dada de baja' })
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarObraDto,
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<ObraDetalleDto> {
    return this.obras.actualizar(id, dto, usuario);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de una obra con sus ejemplares' })
  @ApiOkResponse({ type: ObraDetalleDto })
  @ApiNotFoundResponse({ description: 'La obra no existe o está dada de baja' })
  detalle(@Param('id', ParseUUIDPipe) id: string): Promise<ObraDetalleDto> {
    return this.obras.detalle(id);
  }
}
