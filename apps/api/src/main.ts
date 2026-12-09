import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Toutes les routes sont servies sous /api (le front Vite y redirige en dev).
  app.setGlobalPrefix('api');
  // Lit l'en-tête Cookie et remplit req.cookies (utilisé par l'AuthGuard).
  app.use(cookieParser());
  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port);
  console.log(`Kataru API prête sur http://localhost:${port}/api`);
}

void bootstrap();
