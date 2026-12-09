import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import {
  createCommentSchema,
  reviewDecisionSchema,
  submitCharacterSchema,
  type Character,
  type CharacterComment,
  type CreateCommentInput,
  type ReviewDecisionInput,
  type SubmitCharacterInput,
} from '@kataru/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequireRole, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { RecruitmentService } from './recruitment.service.js';

/**
 * Concept Nest : deux contrôleurs peuvent partager le même préfixe
 * (`characters`). Nest fusionne leurs routes ; on sépare juste le code par sujet.
 */
@Controller('characters')
@UseGuards(UniverseGuard)
export class RecruitmentController {
  constructor(private readonly recruitment: RecruitmentService) {}

  /** GET /api/characters/review-queue : la file de validation (MJ). */
  @Get('review-queue')
  @RequireRole('mj')
  queue(@Universe() ctx: UniverseContext): Promise<Character[]> {
    return this.recruitment.queue(ctx);
  }

  /** POST /api/characters/:id/submit : soumettre ma fiche au staff. */
  @Post(':id/submit')
  submit(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(submitCharacterSchema)) body: SubmitCharacterInput,
  ): Promise<Character> {
    return this.recruitment.submit(ctx, id, body.message);
  }

  /** POST /api/characters/:id/withdraw : reprendre ma candidature pour la modifier. */
  @Post(':id/withdraw')
  withdraw(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<Character> {
    return this.recruitment.withdraw(ctx, id);
  }

  /** POST /api/characters/:id/review : valider, demander des modifs ou refuser (MJ). */
  @Post(':id/review')
  @RequireRole('mj')
  review(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(reviewDecisionSchema)) body: ReviewDecisionInput,
  ): Promise<Character> {
    return this.recruitment.review(ctx, id, body);
  }

  /** GET /api/characters/:id/comments : le fil de la candidature. */
  @Get(':id/comments')
  comments(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<CharacterComment[]> {
    return this.recruitment.comments(ctx, id);
  }

  /** POST /api/characters/:id/comments : écrire dans le fil. */
  @Post(':id/comments')
  comment(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createCommentSchema)) body: CreateCommentInput,
  ): Promise<CharacterComment[]> {
    return this.recruitment.addComment(ctx, id, body.body);
  }
}
