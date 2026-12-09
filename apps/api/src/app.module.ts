import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './health/health.module.js';

/**
 * Module racine. Chaque fonctionnalité de Kataru (personnages, scènes,
 * lieux, économie…) sera un module importé ici, et rien d'autre.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    DatabaseModule,
    HealthModule,
  ],
})
export class AppModule {}
