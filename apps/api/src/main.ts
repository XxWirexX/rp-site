import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Toutes les routes sont servies sous /api (le front Vite y redirige en dev).
  app.setGlobalPrefix('api');
  // L'API est derrière des proxys (Vite en dev ; Traefik puis nginx en prod, sur
  // le réseau Docker privé). On leur fait confiance pour X-Forwarded-For, sinon
  // req.ip serait l'IP de nginx et la limite de débit du login serait commune
  // à tous les joueurs.
  app.set('trust proxy', 'loopback, uniquelocal');
  // Lit l'en-tête Cookie et remplit req.cookies (utilisé par l'AuthGuard).
  app.use(cookieParser());
  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port);
  console.log(`Kataru API prête sur http://localhost:${port}/api`);
}

void bootstrap();
