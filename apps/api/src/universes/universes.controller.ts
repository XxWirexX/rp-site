import { Body, Controller, Get, Patch, Put, UseGuards } from '@nestjs/common';
import {
  sheetTemplateSchema,
  updateUniverseSchema,
  type SheetTemplate,
  type UniverseView,
  type UpdateUniverseInput,
} from '@kataru/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import { RequireRole, Universe, type UniverseContext } from './universe-context.js';
import { UniverseGuard } from './universe.guard.js';
import { UniversesService } from './universes.service.js';

/**
 * Concept Nest : `@UseGuards(UniverseGuard)` sur la classe s'applique à toutes
 * ses routes. Chaque méthode reçoit donc l'univers courant via @Universe().
 */
@Controller('universe')
@UseGuards(UniverseGuard)
export class UniversesController {
  constructor(
    private readonly universes: UniversesService,
    private readonly staffLog: StaffLogService,
  ) {}

  /** GET /api/universe : l'univers, son modèle de fiche, mon rôle et mon perso actif. */
  @Get()
  get(@Universe() ctx: UniverseContext): UniverseView {
    return this.universes.view(ctx);
  }

  /** PATCH /api/universe : nom, description, quota de persos (admin). */
  @Patch()
  @RequireRole('admin')
  async update(
    @Universe() ctx: UniverseContext,
    @Body(new ZodValidationPipe(updateUniverseSchema)) body: UpdateUniverseInput,
  ): Promise<UniverseView> {
    const universe = await this.universes.update(ctx.universe.id, body);
    await this.staffLog.record(ctx, { action: 'universe.update', targetType: 'universe', targetId: universe.id, targetLabel: universe.name, detail: body });
    return this.universes.view({ ...ctx, universe });
  }

  /** PUT /api/universe/sheet-template : remplace le modèle de fiche (MJ et admin). */
  @Put('sheet-template')
  @RequireRole('mj')
  async updateTemplate(
    @Universe() ctx: UniverseContext,
    @Body(new ZodValidationPipe(sheetTemplateSchema)) body: SheetTemplate,
  ): Promise<UniverseView> {
    const universe = await this.universes.updateTemplate(ctx.universe.id, body);
    await this.staffLog.record(ctx, { action: 'universe.template', targetType: 'universe', targetId: universe.id, targetLabel: universe.name });
    return this.universes.view({ ...ctx, universe });
  }
}
