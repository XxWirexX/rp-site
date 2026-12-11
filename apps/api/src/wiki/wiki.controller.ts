import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { saveWikiPageSchema, type WikiPage, type WikiPageSummary, type WikiRevision, type WikiSearchResult } from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequireRole, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { WikiService } from './wiki.service.js';

type SaveBody = z.output<typeof saveWikiPageSchema>;
const searchQuery = z.object({ q: z.string().trim().min(2, 'Deux lettres au moins').max(100) });
const titleQuery = z.object({ title: z.string().trim().min(1).max(80) });

@Controller('wiki/pages')
@UseGuards(UniverseGuard)
export class WikiController {
  constructor(private readonly wiki: WikiService) {}

  @Get()
  list(@Universe() ctx: UniverseContext): Promise<WikiPageSummary[]> {
    return this.wiki.list(ctx);
  }

  /**
   * GET /api/wiki/pages/search?q=… — déclarée avant `:id` : Nest essaie les
   * routes dans l'ordre, et `:id` attraperait « search » sinon (ici le
   * ParseUUIDPipe renverrait même une 400).
   */
  @Get('search')
  search(@Universe() ctx: UniverseContext, @Query(new ZodValidationPipe(searchQuery)) q: z.infer<typeof searchQuery>): Promise<WikiSearchResult[]> {
    return this.wiki.search(ctx, q.q);
  }

  /** GET /api/wiki/pages/by-title?title=… : suivre un lien [[Titre]]. */
  @Get('by-title')
  byTitle(@Universe() ctx: UniverseContext, @Query(new ZodValidationPipe(titleQuery)) q: z.infer<typeof titleQuery>): Promise<WikiPage> {
    return this.wiki.byTitle(ctx, q.title);
  }

  @Get(':id')
  get(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<WikiPage> {
    return this.wiki.get(ctx, id);
  }

  @Get(':id/revisions')
  revisions(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<WikiRevision[]> {
    return this.wiki.revisions(ctx, id);
  }

  @Post()
  @RequireRole('mj')
  create(@Universe() ctx: UniverseContext, @Body(new ZodValidationPipe(saveWikiPageSchema)) body: SaveBody): Promise<WikiPage> {
    return this.wiki.create(ctx, body);
  }

  @Patch(':id')
  @RequireRole('mj')
  update(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(saveWikiPageSchema)) body: SaveBody,
  ): Promise<WikiPage> {
    return this.wiki.update(ctx, id, body);
  }

  @Delete(':id')
  @RequireRole('mj')
  @HttpCode(204)
  async remove(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.wiki.remove(ctx, id);
  }
}
