import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { addParticipantSchema, createSceneSchema, updateSceneSchema, type Scene, type UpdateSceneInput } from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { ScenesService } from './scenes.service.js';

export type CreateSceneBody = z.output<typeof createSceneSchema>;

/**
 * Concept Nest : `@Query()` lit la query string (?locationId=…&status=…).
 * Tout y arrive en texte : on la valide avec Zod comme un corps de requête.
 */
const listQuery = z.object({
  locationId: z.uuid().optional(),
  status: z.enum(['ongoing', 'ended']).optional(),
  /** ?mine=true : seulement les scènes où j'ai un perso. */
  mine: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

@Controller('scenes')
@UseGuards(UniverseGuard)
export class ScenesController {
  constructor(private readonly scenes: ScenesService) {}

  /** GET /api/scenes?locationId=…&status=… : les scènes que je peux voir, les plus actives d'abord. */
  @Get()
  list(@Universe() ctx: UniverseContext, @Query(new ZodValidationPipe(listQuery)) query: z.infer<typeof listQuery>): Promise<Scene[]> {
    return this.scenes.list(ctx, query);
  }

  /**
   * GET /api/scenes/to-reply : les scènes où c'est à moi d'écrire.
   * Concept Nest : les routes sont essayées dans l'ordre de déclaration ;
   * celle-ci doit donc venir avant `:id`, sinon « to-reply » serait pris pour
   * un id (et refusé par ParseUUIDPipe).
   */
  @Get('to-reply')
  toReply(@Universe() ctx: UniverseContext): Promise<Scene[]> {
    return this.scenes.toReply(ctx);
  }

  @Get(':id')
  get(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<Scene> {
    return this.scenes.get(ctx, id);
  }

  /** POST /api/scenes : ouvrir une scène dans un lieu (tout joueur). */
  @Post()
  create(@Universe() ctx: UniverseContext, @Body(new ZodValidationPipe(createSceneSchema)) body: CreateSceneBody): Promise<Scene> {
    return this.scenes.create(ctx, body);
  }

  /** PATCH /api/scenes/:id : titre, visibilité, terminer/rouvrir (créateur ou staff). */
  @Patch(':id')
  update(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateSceneSchema)) body: UpdateSceneInput,
  ): Promise<Scene> {
    return this.scenes.update(ctx, id, body);
  }

  /** POST /api/scenes/:id/participants : inviter un perso (créateur ou staff). */
  @Post(':id/participants')
  invite(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(addParticipantSchema)) body: z.infer<typeof addParticipantSchema>,
  ): Promise<Scene> {
    return this.scenes.addParticipant(ctx, id, body.characterId);
  }

  /**
   * DELETE /api/scenes/:id/participants/:characterId : retirer un perso, ou quitter la scène.
   * 204 sans corps : après avoir quitté une scène privée, on ne peut plus la lire.
   */
  @Delete(':id/participants/:characterId')
  @HttpCode(204)
  async removeParticipant(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('characterId', ParseUUIDPipe) characterId: string,
  ): Promise<void> {
    await this.scenes.removeParticipant(ctx, id, characterId);
  }
}
