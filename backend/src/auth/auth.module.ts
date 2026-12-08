import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsuariosModule } from '../usuarios/usuarios.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { RefreshToken } from './entities/refresh-token.entity';
import { GoogleAuthService } from './google-auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { PasswordService } from './password.service';

/** RNF-03 · Intentos de inicio de sesión por IP y por minuto. */
export const INTENTOS_LOGIN_POR_MINUTO = 10;
export const MENSAJE_DEMASIADOS_INTENTOS =
  'Demasiados intentos de inicio de sesión. Espere un minuto e intente de nuevo';

/** Autenticación JWT, refresh tokens y RBAC (HU-001, HU-022) */
@Module({
  imports: [
    UsuariosModule,
    TypeOrmModule.forFeature([RefreshToken]),
    // Frena la fuerza bruta en /auth/login y /auth/google. Se omite en las
    // pruebas automáticas, que inician sesión muchas veces desde la misma IP.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: INTENTOS_LOGIN_POR_MINUTO }],
      // El catálogo público (ADR-023) comparte el límite por IP, con su propio mensaje.
      errorMessage: (contexto) =>
        contexto
          .switchToHttp()
          .getRequest<{ url?: string }>()
          .url?.startsWith('/publico/')
          ? 'Demasiadas consultas seguidas. Espere un minuto e intente de nuevo'
          : MENSAJE_DEMASIADOS_INTENTOS,
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordService,
    GoogleAuthService,
    // Guards globales, en este orden: primero autenticación (401), luego rol (403).
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
  exports: [PasswordService, GoogleAuthService],
})
export class AuthModule {}
