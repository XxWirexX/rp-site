import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { createCharacterSchema, updateCharacterSchema, type Character } from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { Universe, type UniverseContext, AllowWhileSuspended } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { CharactersService } from './characters.service.js';

/** Ce que le contrôleur reçoit une fois le corps validé (valeurs par défaut appliquées). */
export type CreateCharacterBody = z.output<typeof createCharacterSchema>;
export type UpdateCharacterBody = z.output<typeof updateCharacterSchema>;

const selectSchema = z.object({ characterId: z.uuid().nullable() });

@Controller('characters')
@UseGuards(UniverseGuard)
export class CharactersController {
  constructor(private readonly characters: CharactersService) {}

  /** GET /api/characters : l'annuaire des persos de l'univers. */
  @Get()
  list(@Universe() ctx: UniverseContext): Promise<Character[]> {
    return this.characters.list(ctx);
  }

  /**
   * GET /api/characters/mine : mes persos.
   * Déclarée *avant* `:id`, sinon Nest prendrait « mine » pour un id.
   */
  @Get('mine')
  mine(@Universe() ctx: UniverseContext): Promise<Character[]> {
    return this.characters.listMine(ctx);
  }

  /** PUT /api/characters/active : le sélecteur de perso. */
  @Put('active')
  @AllowWhileSuspended()
  @HttpCode(204)
  async select(
    @Universe() ctx: UniverseContext,
    @Body(new ZodValidationPipe(selectSchema)) body: z.infer<typeof selectSchema>,
  ): Promise<void> {
    await this.characters.select(ctx, body.characterId);
  }

  /**
   * GET /api/characters/:id
   * Concept Nest : `ParseUUIDPipe` est un pipe fourni par Nest. Si l'id n'est
   * pas un UUID, la requête s'arrête sur un 400 avant d'atteindre la base.
   */
  @Get(':id')
  get(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<Character> {
    return this.characters.get(ctx, id);
  }

  /** POST /api/characters : créer un perso en brouillon (dans la limite du quota). */
  @Post()
  create(
    @Universe() ctx: UniverseContext,
    @Body(new ZodValidationPipe(createCharacterSchema)) body: CreateCharacterBody,
  ): Promise<Character> {
    return this.characters.create(ctx, body);
  }

  /** PATCH /api/characters/:id : modifier nom, apparence, statut ou fiche (propriétaire ou staff). */
  @Patch(':id')
  update(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCharacterSchema)) body: UpdateCharacterBody,
  ): Promise<Character> {
    return this.characters.update(ctx, id, body);
  }

  /** DELETE /api/characters/:id : supprimer un brouillon ou un perso refusé. */
  @Delete(':id')
  @HttpCode(204)
  async remove(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.characters.remove(ctx, id);
  }
}
