import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { searchQuerySchema, type SearchResults } from '@kataru/shared';
import { z } from 'zod';
import { CharactersService } from '../characters/characters.service.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ScenesService } from '../scenes/scenes.service.js';
import { Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { WikiService } from '../wiki/wiki.service.js';

/**
 * GET /api/search?q=… : la recherche globale.
 *
 * Ce controller n'a pas de service à lui : il assemble les recherches des
 * autres modules (persos, scènes, wiki), qui gardent chacun leurs règles
 * d'accès. C'est pour ça que SearchModule importe ces modules, et qu'ils
 * exportent leurs services.
 */
@Controller('search')
@UseGuards(UniverseGuard)
export class SearchController {
  constructor(
    private readonly characters: CharactersService,
    private readonly scenes: ScenesService,
    private readonly wiki: WikiService,
  ) {}

  @Get()
  async search(@Universe() ctx: UniverseContext, @Query(new ZodValidationPipe(searchQuerySchema)) { q }: z.infer<typeof searchQuerySchema>): Promise<SearchResults> {
    // Les quatre requêtes partent en même temps.
    const [characters, scenes, posts, wiki] = await Promise.all([
      this.characters.search(ctx, q),
      this.scenes.search(ctx, q),
      this.scenes.searchPosts(ctx, q),
      this.wiki.search(ctx, q),
    ]);
    return { characters, scenes, posts, wiki };
  }
}
