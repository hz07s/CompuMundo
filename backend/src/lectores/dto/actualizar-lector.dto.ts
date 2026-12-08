import { PartialType } from '@nestjs/swagger';
import { CrearLectorDto } from './crear-lector.dto';

/**
 * HU-011 · Edición de un lector: todos los campos son opcionales y solo se
 * cambian los enviados. Las reglas del alta (formato del DNI, fecha no futura,
 * apoderado y consentimiento si es menor) se vuelven a validar sobre el
 * resultado final, no solo sobre lo enviado.
 */
export class ActualizarLectorDto extends PartialType(CrearLectorDto) {}
