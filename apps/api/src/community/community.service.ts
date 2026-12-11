import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, asc, count, desc, eq, gt, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { hrpChannels, hrpMessages, hrpReads, type Database, type HrpChannelRow, type HrpMessageRow } from '@kataru/db';
import {
  hasRole,
  type CreateHrpChannelInput,
  type HrpChannel,
  type HrpMessage,
  type HrpMessagePage,
  type UpdateHrpChannelInput,
} from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';

export const CommunityEvents = {
  /** Un message HRP a été créé, modifié ou supprimé : le temps réel le relaie aux membres. */
  messageSaved: 'hrp.message.saved',
} as const;
export type HrpMessageSavedEvent = { userIds: string[]; message: HrpMessage };

/**
 * L'espace HRP : les salons hors jeu d'un univers et leurs messages.
 * Un univers sans salon reçoit à la première visite « Annonces » et « Général ».
 */
@Injectable()
export class CommunityService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly users: UsersService,
    private readonly universes: UniversesService,
    private readonly notifications: NotificationsService,
    private readonly staffLog: StaffLogService,
    private readonly events: EventEmitter2,
  ) {}

  // ── Salons ─────────────────────────────────────────────────────────────────

  async channels(ctx: UniverseContext): Promise<HrpChannel[]> {
    let rows = await this.channelRows(ctx);
    if (rows.length === 0) {
      await this.db
        .insert(hrpChannels)
        .values([
          { universeId: ctx.universe.id, name: 'Annonces', kind: 'announcements', position: 0, description: 'Les nouvelles du staff.' },
          { universeId: ctx.universe.id, name: 'Général', kind: 'discussion', position: 1, description: 'Discussion libre entre joueurs.' },
        ]);
      rows = await this.channelRows(ctx);
    }
    // Non-lus : messages des autres, non supprimés, plus récents que ma dernière lecture.
    const me = ctx.member.userId;
    const unread = await this.db
      .select({ channelId: hrpMessages.channelId, n: count() })
      .from(hrpMessages)
      .innerJoin(hrpChannels, eq(hrpChannels.id, hrpMessages.channelId))
      .leftJoin(hrpReads, and(eq(hrpReads.channelId, hrpMessages.channelId), eq(hrpReads.userId, me)))
      .where(
        and(
          eq(hrpChannels.universeId, ctx.universe.id),
          isNull(hrpMessages.deletedAt),
          or(isNull(hrpMessages.authorId), ne(hrpMessages.authorId, me)),
          or(isNull(hrpReads.lastReadAt), gt(hrpMessages.createdAt, hrpReads.lastReadAt)),
        ),
      )
      .groupBy(hrpMessages.channelId);
    const unreadBy = new Map(unread.map((u) => [u.channelId, u.n]));
    return rows.map((r) => this.toChannel(ctx, r, unreadBy.get(r.id) ?? 0));
  }

  async createChannel(ctx: UniverseContext, input: CreateHrpChannelInput & { kind: HrpChannelRow['kind']; position: number }): Promise<HrpChannel[]> {
    const [row] = await this.db
      .insert(hrpChannels)
      .values({ universeId: ctx.universe.id, name: input.name, description: input.description ?? null, kind: input.kind, position: input.position })
      .returning();
    await this.staffLog.record(ctx, { action: 'hrp.channel.create', targetType: 'hrp_channel', targetId: row!.id, targetLabel: row!.name });
    return this.channels(ctx);
  }

  async updateChannel(ctx: UniverseContext, id: string, input: UpdateHrpChannelInput): Promise<HrpChannel[]> {
    const row = await this.findChannel(ctx, id);
    await this.db.update(hrpChannels).set(input).where(eq(hrpChannels.id, id));
    await this.staffLog.record(ctx, { action: 'hrp.channel.update', targetType: 'hrp_channel', targetId: id, targetLabel: input.name ?? row.name });
    return this.channels(ctx);
  }

  async removeChannel(ctx: UniverseContext, id: string): Promise<HrpChannel[]> {
    const row = await this.findChannel(ctx, id);
    const all = await this.channelRows(ctx);
    if (all.length <= 1) throw new ConflictException('Garde au moins un salon');
    await this.db.delete(hrpChannels).where(eq(hrpChannels.id, id));
    await this.staffLog.record(ctx, { action: 'hrp.channel.delete', targetType: 'hrp_channel', targetId: id, targetLabel: row.name });
    return this.channels(ctx);
  }

  // ── Messages ───────────────────────────────────────────────────────────────

  async page(ctx: UniverseContext, channelId: string, before?: string, limit = 50): Promise<HrpMessagePage> {
    await this.findChannel(ctx, channelId);
    let cursor: SQL | undefined;
    if (before) {
      const ref = await this.db.query.hrpMessages.findFirst({ where: and(eq(hrpMessages.id, before), eq(hrpMessages.channelId, channelId)) });
      if (ref) cursor = or(lt(hrpMessages.createdAt, ref.createdAt), and(eq(hrpMessages.createdAt, ref.createdAt), lt(hrpMessages.id, ref.id)));
    }
    const rows = await this.db
      .select()
      .from(hrpMessages)
      .where(and(eq(hrpMessages.channelId, channelId), cursor))
      .orderBy(desc(hrpMessages.createdAt), desc(hrpMessages.id))
      .limit(limit + 1);
    return { messages: await this.toDtos(ctx, rows.slice(0, limit).reverse()), hasMore: rows.length > limit };
  }

  async post(ctx: UniverseContext, channelId: string, body: string): Promise<HrpMessage> {
    const channel = await this.findChannel(ctx, channelId);
    if (!this.canWrite(ctx, channel)) throw new ForbiddenException('Seul le staff écrit dans les annonces');
    const [row] = await this.db.insert(hrpMessages).values({ channelId, authorId: ctx.member.userId, body }).returning();
    await this.db.update(hrpChannels).set({ lastMessageAt: row!.createdAt }).where(eq(hrpChannels.id, channelId));
    // Mon propre message : le salon est lu jusque-là.
    await this.markRead(ctx, channelId);

    const message = await this.saved(ctx, row!);
    if (channel.kind === 'announcements') {
      const excerpt = body.length > 140 ? `${body.slice(0, 140)}…` : body;
      for (const m of await this.universes.members(ctx.universe.id)) {
        await this.notifications.notify({ universeId: ctx.universe.id, userId: m.userId, kind: 'announcement', actorId: ctx.member.userId, detail: excerpt });
      }
    }
    return message;
  }

  async edit(ctx: UniverseContext, channelId: string, id: string, body: string): Promise<HrpMessage> {
    const row = await this.findMessage(ctx, channelId, id);
    if (row.authorId !== ctx.member.userId) throw new ForbiddenException('Ce message n’est pas le tien');
    if (row.deletedAt) throw new ConflictException('Ce message a été supprimé');
    const [updated] = await this.db.update(hrpMessages).set({ body, editedAt: new Date() }).where(eq(hrpMessages.id, id)).returning();
    return this.saved(ctx, updated!);
  }

  async remove(ctx: UniverseContext, channelId: string, id: string): Promise<HrpMessage> {
    const row = await this.findMessage(ctx, channelId, id);
    const staff = hasRole(ctx.member.role, 'mj');
    if (row.authorId !== ctx.member.userId && !staff) throw new ForbiddenException('Ce message n’est pas le tien');
    const [updated] = await this.db
      .update(hrpMessages)
      .set({ deletedAt: row.deletedAt ?? new Date() })
      .where(eq(hrpMessages.id, id))
      .returning();
    if (row.authorId !== ctx.member.userId && !row.deletedAt) {
      const author = row.authorId ? (await this.users.publicProfiles([row.authorId])).get(row.authorId) : undefined;
      await this.staffLog.record(ctx, {
        action: 'hrp.message.delete',
        targetType: 'hrp_message',
        targetId: id,
        targetLabel: author ? `@${author.username}` : null,
        detail: { excerpt: row.body.slice(0, 200) },
      });
    }
    return this.saved(ctx, updated!);
  }

  async markRead(ctx: UniverseContext, channelId: string): Promise<void> {
    await this.db
      .insert(hrpReads)
      .values({ channelId, userId: ctx.member.userId, lastReadAt: new Date() })
      .onConflictDoUpdate({ target: [hrpReads.channelId, hrpReads.userId], set: { lastReadAt: sql`now()` } });
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  private canWrite(ctx: UniverseContext, channel: HrpChannelRow): boolean {
    return channel.kind === 'discussion' || hasRole(ctx.member.role, 'mj');
  }

  /** Relaie le message à tous les membres (le temps réel écoute), sans les droits de l'auteur. */
  private async saved(ctx: UniverseContext, row: HrpMessageRow): Promise<HrpMessage> {
    const [dto] = await this.toDtos(ctx, [row]);
    const members = await this.universes.members(ctx.universe.id);
    const event: HrpMessageSavedEvent = { userIds: members.map((m) => m.userId), message: { ...dto!, canEdit: false, canDelete: false } };
    this.events.emit(CommunityEvents.messageSaved, event);
    return dto!;
  }

  private channelRows(ctx: UniverseContext) {
    return this.db.query.hrpChannels.findMany({
      where: eq(hrpChannels.universeId, ctx.universe.id),
      orderBy: [asc(hrpChannels.position), asc(hrpChannels.createdAt)],
    });
  }

  private async findChannel(ctx: UniverseContext, id: string): Promise<HrpChannelRow> {
    const row = await this.db.query.hrpChannels.findFirst({ where: and(eq(hrpChannels.id, id), eq(hrpChannels.universeId, ctx.universe.id)) });
    if (!row) throw new NotFoundException('Salon introuvable');
    return row;
  }

  private async findMessage(ctx: UniverseContext, channelId: string, id: string): Promise<HrpMessageRow> {
    await this.findChannel(ctx, channelId);
    const row = await this.db.query.hrpMessages.findFirst({ where: and(eq(hrpMessages.id, id), eq(hrpMessages.channelId, channelId)) });
    if (!row) throw new NotFoundException('Message introuvable');
    return row;
  }

  private toChannel(ctx: UniverseContext, r: HrpChannelRow, unread: number): HrpChannel {
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      kind: r.kind,
      position: r.position,
      lastMessageAt: r.lastMessageAt?.toISOString() ?? null,
      unread,
      canWrite: this.canWrite(ctx, r),
    };
  }

  private async toDtos(ctx: UniverseContext, rows: HrpMessageRow[]): Promise<HrpMessage[]> {
    const authorIds = rows.flatMap((r) => (r.authorId ? [r.authorId] : []));
    const [profiles, roles] = await Promise.all([this.users.publicProfiles(authorIds), this.universes.roles(ctx.universe.id, authorIds)]);
    const staff = hasRole(ctx.member.role, 'mj');
    return rows.map((r) => {
      const mine = r.authorId === ctx.member.userId;
      const deleted = r.deletedAt !== null;
      return {
        id: r.id,
        channelId: r.channelId,
        body: deleted ? '' : r.body,
        author: r.authorId ? (profiles.get(r.authorId) ?? null) : null,
        authorRole: r.authorId ? (roles.get(r.authorId) ?? null) : null,
        createdAt: r.createdAt.toISOString(),
        editedAt: r.editedAt?.toISOString() ?? null,
        deleted,
        canEdit: mine && !deleted,
        canDelete: (mine || staff) && !deleted,
      };
    });
  }
}
