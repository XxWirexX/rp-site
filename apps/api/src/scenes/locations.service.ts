import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq } from 'drizzle-orm';
import { locations, scenes, type Database, type LocationRow } from '@kataru/db';
import type { CreateLocationInput, Location, UpdateLocationInput } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import type { UniverseContext } from '../universes/universe-context.js';

/** Profondeur maximale de l'arbre (pays > région > village > quartier > lieu…). */
const MAX_DEPTH = 8;

/**
 * L'arbre des lieux d'un univers. Tout le monde le lit ; seul le staff le
 * modifie (le contrôleur pose @RequireRole('mj') sur les routes d'écriture).
 */
@Injectable()
export class LocationsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly staffLog: StaffLogService,
  ) {}

  /** Tous les lieux, à plat : le front les range en arbre (buildLocationTree). */
  async list(ctx: UniverseContext, ongoing: Map<string, number>): Promise<Location[]> {
    const rows = await this.db.query.locations.findMany({
      where: eq(locations.universeId, ctx.universe.id),
      orderBy: [asc(locations.position), asc(locations.name)],
    });
    return rows.map((r) => this.toDto(r, ongoing.get(r.id) ?? 0));
  }

  async find(ctx: UniverseContext, id: string): Promise<LocationRow> {
    const row = await this.db.query.locations.findFirst({
      where: and(eq(locations.id, id), eq(locations.universeId, ctx.universe.id)),
    });
    if (!row) throw new NotFoundException('Lieu introuvable');
    return row;
  }

  async create(ctx: UniverseContext, body: CreateLocationInput & { parentId: string | null; position: number }): Promise<LocationRow> {
    if (body.parentId) await this.checkDepth(ctx, body.parentId);
    const [row] = await this.db
      .insert(locations)
      .values({
        universeId: ctx.universe.id,
        parentId: body.parentId,
        name: body.name,
        description: body.description ?? null,
        imageUrl: body.imageUrl ?? null,
        position: body.position,
      })
      .returning();
    await this.staffLog.record(ctx, { action: 'location.create', targetType: 'location', targetId: row!.id, targetLabel: row!.name });
    return row!;
  }

  async update(ctx: UniverseContext, id: string, body: UpdateLocationInput): Promise<LocationRow> {
    await this.find(ctx, id);
    if (body.parentId) {
      // Déplacer un lieu dans un de ses propres sous-lieux créerait une boucle.
      const ancestors = await this.ancestors(ctx, body.parentId);
      if (body.parentId === id || ancestors.includes(id)) {
        throw new BadRequestException('Un lieu ne peut pas être rangé dans lui-même ou dans un de ses sous-lieux');
      }
      await this.checkDepth(ctx, body.parentId);
    }
    const [row] = await this.db
      .update(locations)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(locations.id, id))
      .returning();
    await this.staffLog.record(ctx, { action: 'location.update', targetType: 'location', targetId: id, targetLabel: row!.name });
    return row!;
  }

  /**
   * Supprimer un lieu vide. S'il contient des sous-lieux ou des scènes, on
   * refuse plutôt que de tout effacer : il faut d'abord les déplacer.
   */
  async remove(ctx: UniverseContext, id: string): Promise<void> {
    const location = await this.find(ctx, id);
    const [children] = await this.db.select({ n: count() }).from(locations).where(eq(locations.parentId, id));
    if (children!.n > 0) throw new ConflictException('Ce lieu contient des sous-lieux : déplace-les ou supprime-les d’abord');
    const [inside] = await this.db.select({ n: count() }).from(scenes).where(eq(scenes.locationId, id));
    if (inside!.n > 0) throw new ConflictException('Ce lieu contient des scènes : on ne le supprime pas pour ne pas perdre de RP');
    await this.db.delete(locations).where(eq(locations.id, id));
    await this.staffLog.record(ctx, { action: 'location.delete', targetType: 'location', targetId: id, targetLabel: location.name });
  }

  toDto(r: LocationRow, ongoingScenes = 0): Location {
    return {
      id: r.id,
      parentId: r.parentId,
      name: r.name,
      description: r.description,
      imageUrl: r.imageUrl,
      position: r.position,
      ongoingScenes,
    };
  }

  /** Les ids des lieux qui contiennent `id`, du parent direct jusqu'à la racine. */
  private async ancestors(ctx: UniverseContext, id: string): Promise<string[]> {
    const chain: string[] = [];
    let current: LocationRow | undefined = await this.find(ctx, id);
    while (current.parentId && chain.length <= MAX_DEPTH) {
      chain.push(current.parentId);
      current = await this.find(ctx, current.parentId);
    }
    return chain;
  }

  private async checkDepth(ctx: UniverseContext, parentId: string) {
    // parent + ses ancêtres + le nouveau lieu
    if ((await this.ancestors(ctx, parentId)).length + 2 > MAX_DEPTH) {
      throw new BadRequestException(`Pas plus de ${MAX_DEPTH} niveaux de lieux`);
    }
  }
}
