import { Module } from '@nestjs/common';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

/**
 * Module notifications : le stockage et la lecture des notifications in-app.
 *
 * Concept Nest : ce module *exporte* NotificationsService et ne dépend
 * d'aucun module métier. Ce sont les scènes et le recrutement qui l'importent
 * pour notifier. Le sens des dépendances reste simple : métier → notifications,
 * jamais l'inverse (sinon Nest refuserait de construire les modules, ou il
 * faudrait forwardRef, qu'on évite).
 *
 * Plus tard (emails), un processeur BullMQ se branchera ici, sur l'événement
 * `notification.created`, sans toucher aux modules métier.
 */
@Module({
  imports: [UniversesModule, UsersModule],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
