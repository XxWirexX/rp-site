import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { hrpMessageBodySchema, startDmSchema, type DmConversation, type DmMessage, type DmMessagePage, type StartDmInput } from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AllowWhileSuspended, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { DirectMessagesService } from './direct-messages.service.js';

type MessageBody = z.infer<typeof hrpMessageBodySchema>;
const pageQuery = z.object({ before: z.uuid().optional() });

/**
 * /api/dm/… : messages privés. Un deuxième controller dans CommunityModule ;
 * l'UniverseGuard (membre de l'univers, pas suspendu pour écrire) s'applique
 * à toutes ses routes grâce à @UseGuards sur la classe.
 */
@Controller('dm')
@UseGuards(UniverseGuard)
export class DirectMessagesController {
  constructor(private readonly dm: DirectMessagesService) {}

  @Get('contacts')
  contacts(@Universe() ctx: UniverseContext) {
    return this.dm.contacts(ctx);
  }

  @Get('conversations')
  conversations(@Universe() ctx: UniverseContext): Promise<DmConversation[]> {
    return this.dm.conversations(ctx);
  }

  /** POST /api/dm/conversations : écrire à quelqu'un (reprend la conversation à deux si elle existe). */
  @Post('conversations')
  start(@Universe() ctx: UniverseContext, @Body(new ZodValidationPipe(startDmSchema)) body: StartDmInput): Promise<DmConversation> {
    return this.dm.start(ctx, body);
  }

  @Get('conversations/:id/messages')
  page(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(pageQuery)) q: z.infer<typeof pageQuery>,
  ): Promise<DmMessagePage> {
    return this.dm.page(ctx, id, q.before);
  }

  @Post('conversations/:id/messages')
  post(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(hrpMessageBodySchema)) body: MessageBody,
  ): Promise<DmMessage> {
    return this.dm.post(ctx, id, body.body);
  }

  @Patch('conversations/:id/messages/:messageId')
  edit(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body(new ZodValidationPipe(hrpMessageBodySchema)) body: MessageBody,
  ): Promise<DmMessage> {
    return this.dm.edit(ctx, id, messageId, body.body);
  }

  @Delete('conversations/:id/messages/:messageId')
  remove(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string, @Param('messageId', ParseUUIDPipe) messageId: string): Promise<DmMessage> {
    return this.dm.remove(ctx, id, messageId);
  }

  @Post('conversations/:id/read')
  @HttpCode(204)
  @AllowWhileSuspended()
  async read(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.dm.markRead(ctx, id);
  }

  /** POST /api/dm/conversations/:id/leave : quitter un groupe. */
  @Post('conversations/:id/leave')
  @HttpCode(204)
  @AllowWhileSuspended()
  async leave(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.dm.leave(ctx, id);
  }
}
