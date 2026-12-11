import { Module } from '@nestjs/common';
import { CharactersModule } from '../characters/characters.module.js';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { StaffController } from './staff.controller.js';
import { StaffService } from './staff.service.js';

/**
 * Module staff : gestion des membres (rôles) et lecture du journal.
 * L'écriture du journal est dans StaffLogModule (global), utilisée par tous les modules.
 */
@Module({
  imports: [UniversesModule, UsersModule, CharactersModule],
  controllers: [StaffController],
  providers: [StaffService],
})
export class StaffModule {}
