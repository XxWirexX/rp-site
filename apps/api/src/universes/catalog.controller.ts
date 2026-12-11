import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { createUniverseSchema, type CreateUniverseInput, type UniverseSummary, type UniverseView } from '@kataru/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { UniversesService } from './universes.service.js';

/**
 * Le catalogue des univers : routes *hors* d'un univers (pas d'UniverseGuard),
 * puisqu'on s'en sert justement pour en choisir un, en créer ou en rejoindre.
 *
 * Concept Nest : un module peut déclarer plusieurs contrôleurs. Celui-ci
 * répond sous /api/universes (pluriel : la collection), l'autre sous
 * /api/universe (singulier : l'univers courant, choisi par l'en-tête).
 */
@Controller('universes')
export class CatalogController {
  constructor(private readonly universes: UniversesService) {}

  /** GET /api/universes : tous les univers, les miens d'abord. */
  @Get()
  list(@CurrentUser() user: AuthUser): Promise<UniverseSummary[]> {
    return this.universes.catalog(user.id);
  }

  /** POST /api/universes : créer un univers, dont je deviens l'admin. */
  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createUniverseSchema)) body: CreateUniverseInput,
  ): Promise<UniverseView> {
    const universe = await this.universes.create(user.id, body);
    const member = (await this.universes.getMember(universe.id, user.id))!;
    return this.universes.view({ universe, member });
  }

  /** POST /api/universes/:slug/join : rejoindre un univers (rien ne change si j'en suis déjà). */
  @Post(':slug/join')
  @HttpCode(200)
  async join(@CurrentUser() user: AuthUser, @Param('slug') slug: string): Promise<UniverseView> {
    const universe = await this.universes.join(slug, user.id);
    const member = (await this.universes.getMember(universe.id, user.id))!;
    return this.universes.view({ universe, member });
  }
}
