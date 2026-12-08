import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { setupApp } from './setup-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // La IP real del cliente viene en X-Forwarded-For y la usa el límite de
  // intentos de login. Hay que confiar exactamente en los proxies que hay
  // delante: en Render son 2 (Cloudflare y su balanceador). Con menos, la API
  // ve la IP del proxy (cambia en cada petición y el límite no actúa); con
  // más, un cliente podría falsificar su IP enviando X-Forwarded-For.
  app.set(
    'trust proxy',
    app.get(ConfigService).getOrThrow<number>('TRUST_PROXY_HOPS'),
  );
  setupApp(app);
  app.enableShutdownHooks();

  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'));
}
void bootstrap();
