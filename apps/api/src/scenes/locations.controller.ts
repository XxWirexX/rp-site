import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { createLocationSchema, hasRole, updateLocationSchema, type Location, type LocationPresence, type UpdateLocationInput } from '@kataru/shared';
import type { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RequireRole, Universe, type UniverseContext } from '../universes/universe-context.js';
import { UniverseGuard } from '../universes/universe.guard.js';
import { LocationsService } from './locations.service.js';
import { PresenceService } from './presence.service.js';
import { ScenesService } from './scenes.service.js';

type CreateLocationBody = z.output<typeof createLocationSchema>;

/**
 * /api/locations : l'arbre des lieux. Lecture pour tous, écriture pour le staff
 * (@RequireRole('mj') sur chaque route d'écriture, vérifié par l'UniverseGuard).
 */
@Controller('locations')
@UseGuards(UniverseGuard)
export class LocationsController {
  constructor(
    private readonly locations: LocationsService,
    private readonly scenes: ScenesService,
    private readonly presence: PresenceService,
  ) {}

  /** GET /api/locations : tous les lieux à plat, avec leur nombre de scènes en cours. */
  @Get()
  async list(@Universe() ctx: UniverseContext): Promise<Location[]> {
    return this.locations.list(ctx, await this.scenes.ongoingByLocation(ctx));
  }

  /** GET /api/locations/presence : qui regarde une scène, lieu par lieu (scènes privées : staff seulement). */
  @Get('presence')
  presenceByLocation(@Universe() ctx: UniverseContext): LocationPresence {
    return this.presence.byLocation(hasRole(ctx.member.role, 'mj'));
  }

  @Post()
  @RequireRole('mj')
  async create(
    @Universe() ctx: UniverseContext,
    @Body(new ZodValidationPipe(createLocationSchema)) body: CreateLocationBody,
  ): Promise<Location> {
    return this.locations.toDto(await this.locations.create(ctx, body));
  }

  @Patch(':id')
  @RequireRole('mj')
  async update(
    @Universe() ctx: UniverseContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateLocationSchema)) body: UpdateLocationInput,
  ): Promise<Location> {
    return this.locations.toDto(await this.locations.update(ctx, id, body));
  }

  @Delete(':id')
  @RequireRole('mj')
  @HttpCode(204)
  async remove(@Universe() ctx: UniverseContext, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.locations.remove(ctx, id);
  }
}
