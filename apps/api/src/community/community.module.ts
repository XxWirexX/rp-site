import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { CommunityController } from './community.controller.js';
import { CommunityService } from './community.service.js';
import { DirectMessagesController } from './direct-messages.controller.js';
import { DirectMessagesService } from './direct-messages.service.js';

/**
 * Module communauté : l'espace HRP (salons d'annonces et de discussion) et
 * les messages privés entre joueurs. Deux controllers, deux services.
 * Le temps réel passe par le gateway existant, qui écoute `hrp.message.saved`
 * et pousse le message dans la room personnelle de chaque membre.
 */
@Module({
  imports: [UniversesModule, UsersModule, NotificationsModule],
  controllers: [CommunityController, DirectMessagesController],
  providers: [CommunityService, DirectMessagesService],
})
export class CommunityModule {}
