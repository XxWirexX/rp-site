import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, lt } from 'drizzle-orm';
import { staffActions, type Database } from '@kataru/db';
import { hasRole, type Member, type StaffAction, type UniverseRole } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { CharactersService } from '../characters/characters.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';
import { isSuspended } from '../universes/universes.service.js';
import { ModerationService } from './moderation.service.js';
import { StaffLogService } from './staff-log.service.js';

/** Les outils du staff : les membres et leurs rôles, le journal. */
@Injectable()
export class StaffService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly universes: UniversesService,
    private readonly users: UsersService,
    private readonly characters: CharactersService,
    private readonly log: StaffLogService,
    private readonly moderation: ModerationService,
  ) {}

  async members(ctx: UniverseContext): Promise<Member[]> {
    const rows = await this.universes.members(ctx.universe.id);
    const [profiles, names, warnings] = await Promise.all([
      this.users.publicProfiles(rows.map((r) => r.userId)),
      this.characters.namesByOwner(ctx.universe.id),
      this.moderation.warningCounts(ctx.universe.id),
    ]);
    const rank: Record<UniverseRole, number> = { admin: 0, mj: 1, player: 2 };
    return rows
      .filter((r) => profiles.has(r.userId))
      .map((r) => ({
        user: profiles.get(r.userId)!,
        role: r.role,
        joinedAt: r.joinedAt.toISOString(),
        characters: names.get(r.userId) ?? [],
        suspendedUntil: isSuspended(r) ? r.suspendedUntil!.toISOString() : null,
        warnings: warnings.get(r.userId) ?? 0,
      }))
      .sort((a, b) => rank[a.role] - rank[b.role]);
  }

  /**
   * Changer le rôle d'un membre (admin). Garde-fou : l'univers garde toujours
   * au moins un admin, sinon plus personne ne pourrait le régler.
   */
  async setRole(ctx: UniverseContext, userId: string, role: UniverseRole): Promise<Member[]> {
    const member = await this.universes.getMember(ctx.universe.id, userId);
    if (!member) throw new NotFoundException('Ce joueur n’est pas membre de l’univers');
    if (member.role === role) return this.members(ctx);
    if (member.role === 'admin') {
      const admins = (await this.universes.members(ctx.universe.id)).filter((m) => m.role === 'admin');
      if (admins.length <= 1) throw new BadRequestException('L’univers doit garder au moins un admin : nomme quelqu’un d’autre avant');
    }
    if (!hasRole(ctx.member.role, 'admin')) throw new ForbiddenException('Réservé aux admins');

    await this.universes.setRole(ctx.universe.id, userId, role);
    const profile = (await this.users.publicProfiles([userId])).get(userId);
    await this.log.record(ctx, {
      action: 'member.role',
      targetType: 'user',
      targetId: userId,
      targetLabel: profile ? `@${profile.username}` : null,
      detail: { from: member.role, to: role },
    });
    return this.members(ctx);
  }

  /** Le journal, du plus récent au plus ancien, par pages de 50 (`before` = id de la dernière entrée vue). */
  async journal(ctx: UniverseContext, before?: string): Promise<StaffAction[]> {
    let cursor;
    if (before) {
      const ref = await this.db.query.staffActions.findFirst({ where: eq(staffActions.id, before) });
      if (ref) cursor = lt(staffActions.createdAt, ref.createdAt);
    }
    const rows = await this.db
      .select()
      .from(staffActions)
      .where(and(eq(staffActions.universeId, ctx.universe.id), cursor))
      .orderBy(desc(staffActions.createdAt))
      .limit(50);
    const actors = await this.users.publicProfiles(rows.flatMap((r) => (r.actorId ? [r.actorId] : [])));
    return rows.map((r) => ({
      id: r.id,
      actor: r.actorId ? (actors.get(r.actorId) ?? null) : null,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      targetLabel: r.targetLabel,
      detail: r.detail,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}
