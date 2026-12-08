import { BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

export const MAX_BYTES_IMPORTACION = 5 * 1024 * 1024;

/** Archivo subido (multer en memoria). */
export interface ArchivoSubido {
  buffer: Buffer;
  originalname: string;
  size: number;
}

export const CUERPO_ARCHIVO = {
  schema: {
    type: 'object',
    required: ['archivo'],
    properties: {
      archivo: {
        type: 'string',
        format: 'binary',
        description: 'Archivo .xlsx o .csv (máx. 5 MB)',
      },
    },
  },
};

export const interceptorArchivo = FileInterceptor('archivo', {
  limits: { fileSize: MAX_BYTES_IMPORTACION, files: 1 },
});

export function exigirArchivo(
  archivo: ArchivoSubido | undefined,
  mensaje = 'Adjunte el archivo del catálogo (.xlsx o .csv)',
): Buffer {
  if (!archivo?.buffer?.length) {
    throw new BadRequestException({
      error: 'Bad Request',
      message: mensaje,
      errors: { archivo: [mensaje] },
    });
  }
  return archivo.buffer;
}
