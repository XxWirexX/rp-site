import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { markReadSchema, type MarkReadInput, type NotificationPage } from '@kataru/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AllowWhileSuspended, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
@UseGuards(UniverseGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** GET /api/notifications : mes dernières notifications et le nombre de non lues. */
  @Get()
  list(@Universe() ctx: UniverseContext): Promise<NotificationPage> {
    return this.notifications.list(ctx);
  }

  /**
   * POST /api/notifications/read : { ids }, { sceneId } ou { all: true }.
   * Concept Nest : @HttpCode(200), parce qu'un @Post répond 201 (« créé ») par défaut.
   */
  @Post('read')
  @HttpCode(200)
  @AllowWhileSuspended()
  markRead(@Universe() ctx: UniverseContext, @Body(new ZodValidationPipe(markReadSchema)) body: MarkReadInput): Promise<NotificationPage> {
    return this.notifications.markRead(ctx, body);
  }
}
