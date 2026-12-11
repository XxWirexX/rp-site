import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { updateRoleSchema, type Member, type StaffAction, type UpdateRoleInput } from '@kataru/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequireRole, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { StaffService } from './staff.service.js';

const journalQuery = z.object({ before: z.uuid().optional() });

/**
 * Concept Nest : @RequireRole sur la *classe* vaut pour toutes ses routes
 * (ici : MJ minimum). Une méthode peut le durcir avec son propre @RequireRole
 * (`getAllAndOverride` dans l'UniverseGuard : la méthode l'emporte).
 */
@Controller('staff')
@UseGuards(UniverseGuard)
@RequireRole('mj')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  /** GET /api/staff/members : les membres de l'univers et leur rôle. */
  @Get('members')
  members(@Universe() ctx: UniverseContext): Promise<Member[]> {
    return this.staff.members(ctx);
  }

  /** PATCH /api/staff/members/:userId { role } : nommer MJ, admin, ou rendre joueur (admin). */
  @Patch('members/:userId')
  @RequireRole('admin')
  setRole(
    @Universe() ctx: UniverseContext,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body(new ZodValidationPipe(updateRoleSchema)) body: UpdateRoleInput,
  ): Promise<Member[]> {
    return this.staff.setRole(ctx, userId, body.role);
  }

  /** GET /api/staff/journal?before=… : qui a fait quoi. */
  @Get('journal')
  journal(@Universe() ctx: UniverseContext, @Query(new ZodValidationPipe(journalQuery)) q: z.infer<typeof journalQuery>): Promise<StaffAction[]> {
    return this.staff.journal(ctx, q.before);
  }
}
