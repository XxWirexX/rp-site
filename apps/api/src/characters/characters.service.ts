import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, inArray, ne } from 'drizzle-orm';
import { characters, type CharacterRow, type Database } from '@kataru/db';
import {
  buildSheetSchema,
  hasRole,
  publicSheet,
  type Character,
  type CharacterStatus,
  type SheetTemplate,
  type SheetValues,
} from '@kataru/shared';
import { z } from 'zod';
import { DATABASE } from '../database/database.module.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';
import type { CreateCharacterBody, UpdateCharacterBody } from './characters.controller.js';

/** Statuts qui comptent dans le quota de persos d'un joueur. */
const ALIVE: CharacterStatus[] = ['active', 'paused'];

@Injectable()
export class CharactersService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly users: UsersService,
    private readonly universes: UniversesService,
  ) {}

  /** Tous les persos de l'univers (l'annuaire), sauf les archivés. */
  async list(ctx: UniverseContext): Promise<Character[]> {
    const rows = await this.db.query.characters.findMany({
      where: and(eq(characters.universeId, ctx.universe.id), ne(characters.status, 'archived')),
      orderBy: asc(characters.name),
    });
    return this.toDtos(ctx, rows);
  }

  /** Mes persos, archivés compris. */
  async listMine(ctx: UniverseContext): Promise<Character[]> {
    const rows = await this.db.query.characters.findMany({
      where: and(eq(characters.universeId, ctx.universe.id), eq(characters.ownerId, ctx.member.userId)),
      orderBy: asc(characters.createdAt),
    });
    return this.toDtos(ctx, rows);
  }

  async get(ctx: UniverseContext, id: string): Promise<Character> {
    const [dto] = await this.toDtos(ctx, [await this.find(ctx, id)]);
    return dto!;
  }

  async create(ctx: UniverseContext, body: CreateCharacterBody): Promise<Character> {
    await this.checkQuota(ctx);
    const sheet = this.validateSheet(this.universes.template(ctx.universe), body.sheet);
    const [row] = await this.db
      .insert(characters)
      .values({
        universeId: ctx.universe.id,
        ownerId: ctx.member.userId,
        name: body.name,
        avatarUrl: body.avatarUrl ?? null,
        color: body.color ?? null,
        sheet,
      })
      .returning();
    // Premier perso : il devient automatiquement le perso actif.
    if (!ctx.member.activeCharacterId) {
      await this.universes.setActiveCharacter(ctx.universe.id, ctx.member.userId, row!.id);
    }
    return this.get(ctx, row!.id);
  }

  async update(ctx: UniverseContext, id: string, body: UpdateCharacterBody): Promise<Character> {
    const current = await this.find(ctx, id);
    const isStaff = hasRole(ctx.member.role, 'mj');
    if (current.ownerId !== ctx.member.userId && !isStaff) {
      throw new ForbiddenException('Ce perso ne t’appartient pas');
    }

    if (body.status && body.status !== current.status) {
      // La mort (et la résurrection) se décide côté staff.
      if ((body.status === 'dead' || current.status === 'dead') && !isStaff) {
        throw new ForbiddenException('Seul le staff peut déclarer un perso mort ou le ramener');
      }
      if (ALIVE.includes(body.status) && !ALIVE.includes(current.status)) {
        await this.checkQuota(ctx, current.ownerId);
      }
    }

    // La fiche envoyée remplace entièrement l'ancienne : seuls le propriétaire et
    // le staff arrivent ici, et ils voient tous les champs, secrets compris.
    const sheet = body.sheet !== undefined ? this.validateSheet(this.universes.template(ctx.universe), body.sheet) : undefined;

    await this.db
      .update(characters)
      .set({
        name: body.name,
        avatarUrl: body.avatarUrl,
        color: body.color,
        status: body.status,
        sheet,
        updatedAt: new Date(),
      })
      .where(eq(characters.id, id));

    // Un perso qui n'est plus actif ne peut plus être le perso sélectionné.
    if (body.status && body.status !== 'active') {
      await this.clearActiveIfSelected(ctx, current);
    }
    return this.get(ctx, id);
  }

  /** Le sélecteur : choisir le perso sous lequel j'écris (null pour aucun). */
  async select(ctx: UniverseContext, characterId: string | null): Promise<void> {
    if (characterId) {
      const c = await this.find(ctx, characterId);
      if (c.ownerId !== ctx.member.userId) throw new ForbiddenException('Ce perso ne t’appartient pas');
      if (c.status !== 'active') throw new BadRequestException('Seul un perso actif peut être sélectionné');
    }
    await this.universes.setActiveCharacter(ctx.universe.id, ctx.member.userId, characterId);
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  private async find(ctx: UniverseContext, id: string): Promise<CharacterRow> {
    const row = await this.db.query.characters.findFirst({
      where: and(eq(characters.id, id), eq(characters.universeId, ctx.universe.id)),
    });
    if (!row) throw new NotFoundException('Perso introuvable');
    return row;
  }

  private async checkQuota(ctx: UniverseContext, ownerId = ctx.member.userId) {
    const [result] = await this.db
      .select({ n: count() })
      .from(characters)
      .where(
        and(
          eq(characters.universeId, ctx.universe.id),
          eq(characters.ownerId, ownerId),
          inArray(characters.status, ALIVE),
        ),
      );
    const max = ctx.universe.maxCharactersPerUser;
    if ((result?.n ?? 0) >= max) {
      throw new ConflictException(`Limite atteinte : ${max} perso${max > 1 ? 's' : ''} actif${max > 1 ? 's' : ''} ou en pause par joueur`);
    }
  }

  private validateSheet(template: SheetTemplate, input: Record<string, unknown>): SheetValues {
    const result = buildSheetSchema(template).safeParse(input);
    if (!result.success) {
      // Même forme d'erreur que le ZodValidationPipe, préfixée par « sheet. »
      const { fieldErrors } = z.flattenError(result.error);
      throw new BadRequestException({
        message: 'Fiche invalide',
        errors: {
          formErrors: [],
          fieldErrors: Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [`sheet.${k}`, v])),
        },
      });
    }
    return result.data;
  }

  private async clearActiveIfSelected(ctx: UniverseContext, c: CharacterRow) {
    const owner = await this.universes.ensureMember(ctx.universe.id, c.ownerId);
    if (owner.activeCharacterId === c.id) {
      await this.universes.setActiveCharacter(ctx.universe.id, c.ownerId, null);
    }
  }

  private async toDtos(ctx: UniverseContext, rows: CharacterRow[]): Promise<Character[]> {
    const template = this.universes.template(ctx.universe);
    const owners = await this.users.publicProfiles(rows.map((r) => r.ownerId));
    const isStaff = hasRole(ctx.member.role, 'mj');
    return rows.map((r) => {
      const canEdit = isStaff || r.ownerId === ctx.member.userId;
      return {
        id: r.id,
        universeId: r.universeId,
        owner: owners.get(r.ownerId) ?? { id: r.ownerId, username: '?', displayName: 'Compte supprimé' },
        name: r.name,
        avatarUrl: r.avatarUrl,
        color: r.color,
        status: r.status,
        sheet: canEdit ? r.sheet : publicSheet(template, r.sheet),
        canEdit,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });
  }
}
