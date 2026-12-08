import { Controller, Get, StreamableFile } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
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
import { hoyEnLima } from '../prestamos/dias-habiles.service';
import { Rol } from '../usuarios/rol.enum';
import { RespaldosService } from './respaldos.service';

@ApiTags('respaldos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Sin token o token vencido' })
@ApiForbiddenResponse({ description: 'Solo el Administrador' })
@Roles(Rol.ADMINISTRADOR)
@Controller('respaldos')
export class RespaldosController {
  constructor(private readonly respaldos: RespaldosService) {}

  @Get('completo.xlsx')
  @ApiOperation({
    summary: 'Descargar un respaldo completo en Excel',
    description:
      'Una hoja por tabla (obras, ejemplares, lectores con DNI completo, préstamos, desbloqueos y usuarios sin contraseñas), tomadas en una misma instantánea.',
  })
  @ApiProduces(CONTENT_TYPE_XLSX)
  @ApiOkResponse({ description: 'Archivo .xlsx' })
  async completo(
    @UsuarioActual() usuario: UsuarioAutenticado,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.respaldos.generar(usuario), {
      type: CONTENT_TYPE_XLSX,
      disposition: `attachment; filename="respaldo-cedis-${hoyEnLima()}.xlsx"`,
    });
  }
}
