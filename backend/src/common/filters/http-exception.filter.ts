import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { enmascararDnisEnTexto } from '../utils/dni';

export interface ErrorResponse {
  statusCode: number;
  error: string;
  message: string | string[];
  /** Errores de validación por campo: { titulo: ['...'] }. */
  errors?: Record<string, string[]>;
  path: string;
  timestamp: string;
}

/** Mensajes de Nest y Express que llegan en inglés, traducidos al español. */
export function traducirMensaje(status: number, mensaje: string): string {
  if (/is expected\)$/.test(mensaje)) return 'El identificador no es válido';
  if (status === 400 && /JSON/i.test(mensaje)) {
    return 'El cuerpo de la solicitud no es un JSON válido';
  }
  if (status === 413) return 'La solicitud es demasiado grande';
  if (mensaje.startsWith('Cannot ')) return 'Recurso no encontrado';
  if (status === 503 && mensaje === 'Service Unavailable Exception') {
    return MENSAJE_BD_NO_DISPONIBLE;
  }
  return mensaje;
}

export const MENSAJE_BD_NO_DISPONIBLE =
  'El servicio no está disponible: no hay conexión con la base de datos. Intente de nuevo en unos momentos';

/** Errores de red o de PostgreSQL que indican que la base de datos no responde. */
const CODIGOS_SIN_CONEXION = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  '57P01', // admin_shutdown
  '57P03', // cannot_connect_now
  '08000',
  '08001',
  '08003',
  '08006',
]);

/** ¿El error se debe a que la base de datos no está disponible (CP-17)? */
export function esFallaDeConexion(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { code, driverError } = error as Error & {
    code?: string;
    driverError?: { code?: string };
  };
  return (
    CODIGOS_SIN_CONEXION.has(code ?? '') ||
    CODIGOS_SIN_CONEXION.has(driverError?.code ?? '') ||
    /Connection terminated|connect ECONNREFUSED/i.test(error.message)
  );
}

/**
 * Da a todos los errores de la API la misma forma. Los errores no
 * controlados se registran y se responden como 500 sin filtrar detalles.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const body: ErrorResponse = {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Error interno del servidor',
      path: request.url,
      timestamp: new Date().toISOString(),
    };

    if (exception instanceof HttpException) {
      body.statusCode = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === 'string') {
        body.message = traducirMensaje(body.statusCode, res);
        body.error =
          body.statusCode === 429 ? 'Too Many Requests' : exception.name;
      } else {
        const { message, error, errors } = res as Partial<ErrorResponse>;
        body.message = message ?? exception.message;
        body.error = error ?? exception.name;
        if (typeof body.message === 'string') {
          body.message = traducirMensaje(body.statusCode, body.message);
        }
        if (errors) body.errors = errors;
      }
    } else if (esFallaDeConexion(exception)) {
      // CP-17: sin base de datos se responde 503 y el cliente puede reintentar.
      body.statusCode = HttpStatus.SERVICE_UNAVAILABLE;
      body.error = 'Service Unavailable';
      body.message = MENSAJE_BD_NO_DISPONIBLE;
      this.logger.warn(
        enmascararDnisEnTexto(
          `${request.method} ${request.url}: BD no disponible`,
        ),
      );
    } else {
      // RNF-02: ningún DNI completo se escribe en los logs (URL, mensaje de BD, stack).
      this.logger.error(
        enmascararDnisEnTexto(`${request.method} ${request.url}`),
        enmascararDnisEnTexto(
          exception instanceof Error
            ? (exception.stack ?? exception.message)
            : String(exception),
        ),
      );
    }

    response.status(body.statusCode).json(body);
  }
}
