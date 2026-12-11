import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import {
  createSanctionSchema,
  handleReportSchema,
  reportPostSchema,
  type CreateSanctionInput,
  type HandleReportInput,
  type Report,
  type ReportPostInput,
  type Sanction,
} from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequireRole, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { ModerationService } from './moderation.service.js';

const listQuery = z.object({ status: z.enum(['open', 'handled']).default('open') });

/**
 * Concept Nest : un contrôleur sans préfixe (`@Controller()`) peut déclarer
 * des chemins complets. Ici, le signalement vit « sous » un post
 * (/scenes/:id/posts/:postId/report) mais son code reste dans la modération.
 */
@Controller()
@UseGuards(UniverseGuard)
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  /** POST /api/scenes/:sceneId/posts/:postId/report : tout joueur qui peut lire la scène. */
  @Post('scenes/:sceneId/posts/:postId/report')
  @HttpCode(204)
  async report(
    @Universe() ctx: UniverseContext,
    @Param('sceneId', ParseUUIDPipe) sceneId: string,
    @Param('postId', ParseUUIDPipe) postId: string,
    @Body(new ZodValidationPipe(reportPostSchema)) body: ReportPostInput,
  ): Promise<void> {
    await this.moderation.report(ctx, sceneId, postId, body.reason);
  }

  /** GET /api/staff/reports?status=open|handled */
  @Get('staff/reports')
  @RequireRole('mj')
  list(@Universe() ctx: UniverseContext, @Query(new ZodValidationPipe(listQuery)) q: z.infer<typeof listQuery>): Promise<Report[]> {
    return this.moderation.list(ctx, q.status);
  }

  /** POST /api/staff/reports/:id { action: delete_post | dismiss } */
  @Post('staff/reports/:id')
  @HttpCode(200)
  @RequireRole('mj')
  handle(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(handleReportSchema)) body: HandleReportInput,
  ): Promise<Report[]> {
    return this.moderation.handle(ctx, id, body);
  }

  /** POST /api/staff/sanctions : avertir ou suspendre un joueur. */
  @Post('staff/sanctions')
  @RequireRole('mj')
  sanction(@Universe() ctx: UniverseContext, @Body(new ZodValidationPipe(createSanctionSchema)) body: CreateSanctionInput): Promise<Sanction[]> {
    return this.moderation.sanction(ctx, body);
  }

  /** GET /api/staff/members/:userId/sanctions : l'historique d'un joueur. */
  @Get('staff/members/:userId/sanctions')
  @RequireRole('mj')
  sanctions(@Universe() ctx: UniverseContext, @Param('userId', ParseUUIDPipe) userId: string): Promise<Sanction[]> {
    return this.moderation.sanctions(ctx, userId);
  }

  /** DELETE /api/staff/sanctions/:id : lever une suspension en cours. */
  @Delete('staff/sanctions/:id')
  @RequireRole('mj')
  lift(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<Sanction[]> {
    return this.moderation.lift(ctx, id);
  }
}
