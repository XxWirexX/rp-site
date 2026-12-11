import { Module } from '@nestjs/common';
import { DevController } from './dev.controller.js';
import { DevService } from './dev.service.js';

/**
 * Outils de la phase de développement (aujourd'hui : « remettre mon profil à
 * zéro » pour retester l'accueil depuis le début).
 *
 * Tout est rangé ici pour être facile à retirer : supprimer ce dossier, la
 * ligne DevModule de app.module.ts et le composant DevZone du front.
 * Sans `DEV_TOOLS=true`, les routes d'action répondent 404.
 */
@Module({
  controllers: [DevController],
  providers: [DevService],
})
export class DevModule {}
