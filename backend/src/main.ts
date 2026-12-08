import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { setupApp } from './setup-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Railway entrega la petición a través de un proxy: la IP real del cliente
  // viene en X-Forwarded-For y la usa el límite de intentos de login.
  app.set('trust proxy', 1);
  setupApp(app);
  app.enableShutdownHooks();

  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'));
}
void bootstrap();
