import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './auth/auth.module.js';
import { HealthModule } from './health/health.module.js';
import { UsersModule } from './users/users.module.js';
import { UniversesModule } from './universes/universes.module.js';
import { CharactersModule } from './characters/characters.module.js';
import { ScenesModule } from './scenes/scenes.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { StaffLogModule } from './staff/staff-log.module.js';
import { StaffModule } from './staff/staff.module.js';
import { CommunityModule } from './community/community.module.js';
import { WikiModule } from './wiki/wiki.module.js';
import { SearchModule } from './search/search.module.js';
import { DevModule } from './dev/dev.module.js';

/**
 * Module racine. Chaque fonctionnalité de Kataru (personnages, scènes,
 * lieux, économie…) sera un module importé ici, et rien d'autre.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['../../.env', '.env'] }),
    // Bus d'événements internes (« un post a été enregistré »…), écouté avec @OnEvent.
    EventEmitterModule.forRoot(),
    DatabaseModule,
    StaffLogModule,
    HealthModule,
    UsersModule,
    AuthModule,
    UniversesModule,
    CharactersModule,
    ScenesModule,
    NotificationsModule,
    StaffModule,
    CommunityModule,
    WikiModule,
    SearchModule,
    // Outils de la phase de dev (reset du profil). À retirer avant l'ouverture publique.
    DevModule,
  ],
})
export class AppModule {}
