import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CharactersModule } from '../characters/characters.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { LocationsController } from './locations.controller.js';
import { LocationsService } from './locations.service.js';
import { PostsController } from './posts.controller.js';
import { PostsService } from './posts.service.js';
import { PresenceService } from './presence.service.js';
import { ScenesGateway } from './scenes.gateway.js';
import { SceneNotificationsListener } from './scene-notifications.listener.js';
import { ScenesController } from './scenes.controller.js';
import { ScenesService } from './scenes.service.js';

/**
 * Module lieux et scènes : le cœur du RP.
 * - LocationsService : l'arbre des lieux, géré par le staff ;
 * - ScenesService : les scènes dans les lieux, leur visibilité, leurs participants ;
 * - PostsService : le fil de posts persistant (RP asynchrone), les coulisses HRP et les dés ;
 * - ScenesGateway + PresenceService : le temps réel par-dessus (posts en direct,
 *   qui regarde la scène, « en train d'écrire »).
 *
 * - SceneNotificationsListener : notifie mentions, réponses et invitations
 *   (via NotificationsModule), en écoutant les mêmes événements que le gateway.
 *
 * Il importe CharactersModule (qui exporte CharactersService) pour savoir sous
 * quel perso un joueur a le droit d'écrire, sans lire la table `characters` lui-même.
 */
@Module({
  imports: [AuthModule, UniversesModule, UsersModule, CharactersModule, NotificationsModule],
  controllers: [LocationsController, ScenesController, PostsController],
  // Concept Nest : un gateway se déclare dans `providers`, comme un service.
  providers: [LocationsService, ScenesService, PostsService, PresenceService, ScenesGateway, SceneNotificationsListener],
  // La modération (StaffModule) lit et supprime des posts signalés.
  exports: [ScenesService, PostsService],
})
export class ScenesModule {}
