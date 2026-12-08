import { OmitType, PartialType } from '@nestjs/swagger';
import { CrearObraDto } from './crear-obra.dto';

/** Corrección de los datos de una obra (erratas del registro). Los ejemplares no cambian. */
export class ActualizarObraDto extends PartialType(
  OmitType(CrearObraDto, ['cantidad'] as const),
) {}
