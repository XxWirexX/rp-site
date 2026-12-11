import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  createHrpChannelSchema,
  hrpMessageBodySchema,
  updateHrpChannelSchema,
  type HrpChannel,
  type HrpMessage,
  type HrpMessagePage,
  type UpdateHrpChannelInput,
} from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AllowWhileSuspended, RequireRole, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { CommunityService } from './community.service.js';

type CreateChannelBody = z.output<typeof createHrpChannelSchema>;
type MessageBody = z.infer<typeof hrpMessageBodySchema>;
const pageQuery = z.object({ before: z.uuid().optional() });

@Controller('hrp/channels')
@UseGuards(UniverseGuard)
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  /** GET /api/hrp/channels : les salons, avec mes non-lus. */
  @Get()
  channels(@Universe() ctx: UniverseContext): Promise<HrpChannel[]> {
    return this.community.channels(ctx);
  }

  @Post()
  @RequireRole('mj')
  create(@Universe() ctx: UniverseContext, @Body(new ZodValidationPipe(createHrpChannelSchema)) body: CreateChannelBody): Promise<HrpChannel[]> {
    return this.community.createChannel(ctx, body);
  }

  @Patch(':id')
  @RequireRole('mj')
  update(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateHrpChannelSchema)) body: UpdateHrpChannelInput,
  ): Promise<HrpChannel[]> {
    return this.community.updateChannel(ctx, id, body);
  }

  @Delete(':id')
  @RequireRole('mj')
  remove(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<HrpChannel[]> {
    return this.community.removeChannel(ctx, id);
  }

  /** GET /api/hrp/channels/:id/messages?before=… : du plus ancien au plus récent, par pages de 50. */
  @Get(':id/messages')
  page(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodValidationPipe(pageQuery)) q: z.infer<typeof pageQuery>,
  ): Promise<HrpMessagePage> {
    return this.community.page(ctx, id, q.before);
  }

  @Post(':id/messages')
  post(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(hrpMessageBodySchema)) body: MessageBody,
  ): Promise<HrpMessage> {
    return this.community.post(ctx, id, body.body);
  }

  @Patch(':id/messages/:messageId')
  edit(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body(new ZodValidationPipe(hrpMessageBodySchema)) body: MessageBody,
  ): Promise<HrpMessage> {
    return this.community.edit(ctx, id, messageId, body.body);
  }

  @Delete(':id/messages/:messageId')
  removeMessage(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ): Promise<HrpMessage> {
    return this.community.remove(ctx, id, messageId);
  }

  /** POST /api/hrp/channels/:id/read : j'ai lu le salon jusqu'ici. Permis même suspendu. */
  @Post(':id/read')
  @HttpCode(204)
  @AllowWhileSuspended()
  async read(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.community.markRead(ctx, id);
  }
}
