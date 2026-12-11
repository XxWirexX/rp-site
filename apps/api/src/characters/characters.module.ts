import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { CharacterNotificationsListener } from './character-notifications.listener.js';
import { CharactersController } from './characters.controller.js';
import { CharactersService } from './characters.service.js';
import { RecruitmentController } from './recruitment.controller.js';
import { RecruitmentService } from './recruitment.service.js';

/**
 * Module personnages : plusieurs persos par joueur, fiche générée depuis le
 * modèle de l'univers, sélecteur du perso actif, et recrutement (brouillon,
 * soumission, file de validation du staff, commentaires).
 *
 * Il importe UniversesModule pour l'UniverseGuard et le modèle de fiche, et
 * UsersModule pour afficher le pseudo du joueur de chaque perso. Il ne lit
 * jamais directement les tables de ces modules.
 */
@Module({
  imports: [UniversesModule, UsersModule, NotificationsModule],
  // L'ordre compte : RecruitmentController déclare `review-queue`, qui doit
  // passer avant le `:id` de CharactersController.
  controllers: [RecruitmentController, CharactersController],
  providers: [CharactersService, RecruitmentService, CharacterNotificationsListener],
  // Les scènes ont besoin de savoir sous quel perso on peut écrire.
  exports: [CharactersService],
})
export class CharactersModule {}
