import { Module } from '@nestjs/common';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { WikiController } from './wiki.controller.js';
import { WikiService } from './wiki.service.js';

/**
 * Module wiki : les pages de contexte d'un univers. UniversesModule est
 * importé pour l'UniverseGuard ; le journal du staff vient du StaffLogModule
 * global, sans import.
 */
@Module({
  imports: [UniversesModule, UsersModule],
  controllers: [WikiController],
  providers: [WikiService],
  // Exporté pour la recherche globale (SearchModule).
  exports: [WikiService],
})
export class WikiModule {}
