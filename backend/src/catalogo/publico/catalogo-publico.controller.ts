import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Public } from '../../auth/decorators/public.decorator';
import {
  CatalogoPublicoDto,
  ConsultarCatalogoPublicoDto,
} from './catalogo-publico.dto';
import { CatalogoPublicoService } from './catalogo-publico.service';

/** Consultas por minuto e IP: holgado para una persona, frena el raspado masivo. */
export const CONSULTAS_PUBLICAS_POR_MINUTO = 120;

/**
 * ADR-023 · Catálogo público, sin sesión: los estudiantes consultan desde su
 * celular si una obra está disponible antes de ir a la biblioteca.
 */
@ApiTags('publico')
@Public()
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: CONSULTAS_PUBLICAS_POR_MINUTO, ttl: 60_000 } })
@ApiTooManyRequestsResponse({ description: 'Demasiadas consultas seguidas' })
@Controller('publico/catalogo')
export class CatalogoPublicoController {
  constructor(private readonly catalogo: CatalogoPublicoService) {}

  @Get()
  @ApiOperation({
    summary: 'Buscar en el catálogo público',
    description:
      'Sin sesión. Por título, autor o categoría (sin distinguir tildes), con cuántos ejemplares hay y cuántos están disponibles. Si no hay ninguno, la fecha pactada más próxima de devolución. No expone códigos de ejemplar ni datos de lectores.',
  })
  @ApiOkResponse({ type: CatalogoPublicoDto })
  @ApiBadRequestResponse({ description: 'Parámetros inválidos' })
  buscar(
    @Query() consulta: ConsultarCatalogoPublicoDto,
  ): Promise<CatalogoPublicoDto> {
    return this.catalogo.buscar(consulta);
  }

  @Get('categorias')
  @ApiOperation({ summary: 'Categorías del catálogo público' })
  @ApiOkResponse({ type: [String] })
  categorias(): Promise<string[]> {
    return this.catalogo.categorias();
  }
}
