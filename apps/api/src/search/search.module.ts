import { Module } from '@nestjs/common';
import { CharactersModule } from '../characters/characters.module.js';
import { ScenesModule } from '../scenes/scenes.module.js';
import { UniversesModule } from '../universes/universes.module.js';
import { WikiModule } from '../wiki/wiki.module.js';
import { SearchController } from './search.controller.js';

/** Recherche globale : un controller qui s'appuie sur les services exportés par les autres modules. */
@Module({
  imports: [UniversesModule, CharactersModule, ScenesModule, WikiModule],
  controllers: [SearchController],
})
export class SearchModule {}
