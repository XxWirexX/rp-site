import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { UsersModule } from './users/users.module.js';
import { UniversesModule } from './universes/universes.module.js';
import { CharactersModule } from './characters/characters.module.js';
import { ScenesModule } from './scenes/scenes.module.js';

/**
 * Module racine. Chaque fonctionnalité de Kataru (personnages, scènes,
 * lieux, économie…) sera un module importé ici, et rien d'autre.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    DatabaseModule,
    HealthModule,
    UsersModule,
    AuthModule,
    UniversesModule,
    CharactersModule,
    ScenesModule,
  ],
})
export class AppModule {}
