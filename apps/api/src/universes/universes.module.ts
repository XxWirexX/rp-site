import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { CatalogController } from './catalog.controller.js';
import { UniverseGuard } from './universe.guard.js';
import { UniversesController } from './universes.controller.js';
import { UniversesService } from './universes.service.js';

/**
 * Module univers : le catalogue (créer, rejoindre), l'univers courant, son modèle de fiche, les rôles des joueurs.
 *
 * Concept Nest : on exporte UniverseGuard *et* UniversesService, parce que le
 * guard a besoin du service. Un module qui importe UniversesModule (comme
 * CharactersModule) peut alors écrire @UseGuards(UniverseGuard) : Nest sait
 * construire le guard avec ses dépendances.
 */
@Module({
  imports: [UsersModule],
  controllers: [UniversesController, CatalogController],
  providers: [UniversesService, UniverseGuard],
  exports: [UniversesService, UniverseGuard],
})
export class UniversesModule {}
