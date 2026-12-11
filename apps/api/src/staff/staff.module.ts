import { Module } from '@nestjs/common';
import { CharactersModule } from '../characters/characters.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ScenesModule } from '../scenes/scenes.module.js';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { ModerationController } from './moderation.controller.js';
import { ModerationService } from './moderation.service.js';
import { StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

/**
 * Module staff : gestion des membres (rôles), lecture du journal, et
 * modération (signalements de posts, sanctions).
 * L'écriture du journal est dans StaffLogModule (global), utilisée par tous les modules.
 */
@Module({
  imports: [UniversesModule, UsersModule, CharactersModule, ScenesModule, NotificationsModule],
  controllers: [StaffController, ModerationController],
  providers: [StaffService, ModerationService],
})
export class StaffModule {}
