import { Module } from '@nestjs/common';
import { CharactersModule } from '../characters/characters.module.js';
import { UniversesModule } from '../universes/universes.module.js';
import { UsersModule } from '../users/users.module.js';
import { LocationsController } from './locations.controller.js';
import { LocationsService } from './locations.service.js';
import { PostsController } from './posts.controller.js';
import { PostsService } from './posts.service.js';
import { ScenesController } from './scenes.controller.js';
import { ScenesService } from './scenes.service.js';

/**
 * Module lieux et scènes : le cœur du RP.
 * - LocationsService : l'arbre des lieux, géré par le staff ;
 * - ScenesService : les scènes dans les lieux, leur visibilité, leurs participants ;
 * - PostsService : le fil de posts persistant (RP asynchrone), les coulisses HRP et les dés.
 *
 * Il importe CharactersModule (qui exporte CharactersService) pour savoir sous
 * quel perso un joueur a le droit d'écrire, sans lire la table `characters` lui-même.
 */
@Module({
  imports: [UniversesModule, UsersModule, CharactersModule],
  controllers: [LocationsController, ScenesController, PostsController],
  providers: [LocationsService, ScenesService, PostsService],
})
export class ScenesModule {}
