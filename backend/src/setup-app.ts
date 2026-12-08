import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { REFRESH_COOKIE } from './auth/auth.constants';

/**
 * Orígenes permitidos por CORS a partir de CORS_ORIGIN (separados por coma).
 * El navegador envía el origen sin barra final ni ruta, así que se normaliza
 * lo que suele colarse al copiar la URL: espacios, comillas, `/` final y rutas
 * como `/login`.
 */
export function origenesCors(valor: string): string[] {
  return valor
    .split(',')
    .map((origen) => origen.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean)
    .map((origen) => {
      try {
        return new URL(origen).origin;
      } catch {
        return origen.replace(/\/+$/, '');
      }
    });
}

/** Configuración HTTP compartida por main.ts y las pruebas e2e. */
export function setupApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  // Cabeceras de seguridad (sin X-Powered-By). La CSP se desactiva porque la
  // API no sirve HTML propio salvo Swagger UI, que usa scripts en línea.
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cookieParser());

  app.enableCors({
    origin: origenesCors(config.getOrThrow<string>('CORS_ORIGIN')),
    credentials: true, // el refresh token viaja en cookie httpOnly
  });

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('CompuMundo CEDIS API')
      .setDescription('API del sistema de biblioteca del CEDIS')
      .setVersion('1.0.0')
      .addBearerAuth()
      .addCookieAuth(REFRESH_COOKIE)
      .addTag('health', 'Estado del servicio')
      .addTag('auth', 'Inicio de sesión, renovación y cierre (HU-001)')
      .addTag('usuarios', 'Personal del sistema (solo Administrador)')
      .addTag(
        'obras',
        'Catálogo: obras y ejemplares (HU-002, solo Bibliotecario)',
      )
      .addTag(
        'lectores',
        'Lectores: alta, consulta, edición y verificación (HU-003, HU-009, HU-011)',
      )
      .addTag(
        'prestamos',
        'Préstamos: registro, devolución y consulta (HU-004, HU-005, HU-008)',
      )
      .addTag('reportes', 'Reportes: morosidad exportable (HU-006)')
      .addTag(
        'catalogo',
        'Carga masiva del catálogo desde Excel o CSV y exportación (ADR-021)',
      )
      .addTag(
        'respaldos',
        'Respaldo completo de los datos (solo Administrador)',
      )
      .addTag(
        'publico',
        'Catálogo público, sin sesión: disponibilidad de las obras (ADR-023)',
      )
      .build(),
  );
  // UI en /api/docs y especificación descargable en /api/docs-json
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
  });
}
