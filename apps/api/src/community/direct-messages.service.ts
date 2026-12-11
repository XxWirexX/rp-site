import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, count, desc, eq, gt, inArray, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { dmConversations, dmMessages, dmParticipants, type Database, type DmConversationRow, type DmMessageRow } from '@kataru/db';
import type { DmConversation, DmMessage, DmMessagePage, StartDmInput } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';

export const DirectMessageEvents = {
  /** Un message privé a été créé, modifié ou supprimé : le temps réel le relaie aux participants. */
  saved: 'dm.message.saved',
} as const;
export type DmMessageSavedEvent = { userIds: string[]; message: DmMessage };

type Profile = { id: string; username: string; displayName: string };

/**
 * Les messages privés entre joueurs d'un univers. Le staff n'y a pas accès :
 * c'est privé. Seuls les participants (qui n'ont pas quitté) lisent et écrivent.
 *
 * Un deuxième service dans le même module que les salons HRP : un module Nest
 * regroupe une « feature » (ici : la vie hors jeu), pas forcément une seule classe.
 */
@Injectable()
export class DirectMessagesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly users: UsersService,
    private readonly universes: UniversesService,
    private readonly events: EventEmitter2,
  ) {}

  /** Les membres de l'univers à qui je peux écrire (tous sauf moi), par nom. */
  async contacts(ctx: UniverseContext): Promise<Profile[]> {
    const ids = (await this.universes.members(ctx.universe.id)).map((m) => m.userId).filter((id) => id !== ctx.member.userId);
    const profiles = await this.users.publicProfiles(ids);
    return [...profiles.values()].sort((a, b) => a.displayName.localeCompare(b.displayName, 'fr'));
  }

  /** Mes conversations, la plus récente d'abord, avec non-lus et dernier message. */
  async conversations(ctx: UniverseContext): Promise<DmConversation[]> {
    const me = ctx.member.userId;
    const rows = await this.db
      .select({ conversation: dmConversations, lastReadAt: dmParticipants.lastReadAt })
      .from(dmConversations)
      .innerJoin(dmParticipants, and(eq(dmParticipants.conversationId, dmConversations.id), eq(dmParticipants.userId, me), isNull(dmParticipants.leftAt)))
      .where(eq(dmConversations.universeId, ctx.universe.id))
      .orderBy(desc(dmConversations.lastMessageAt));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.conversation.id);

    const [participants, unread, last] = await Promise.all([
      this.db
        .select({ conversationId: dmParticipants.conversationId, userId: dmParticipants.userId })
        .from(dmParticipants)
        .where(and(inArray(dmParticipants.conversationId, ids), isNull(dmParticipants.leftAt), ne(dmParticipants.userId, me))),
      // Non-lus : messages des autres, non supprimés, arrivés après ma dernière lecture.
      this.db
        .select({ conversationId: dmMessages.conversationId, n: count() })
        .from(dmMessages)
        .innerJoin(dmParticipants, and(eq(dmParticipants.conversationId, dmMessages.conversationId), eq(dmParticipants.userId, me)))
        .where(
          and(
            inArray(dmMessages.conversationId, ids),
            isNull(dmMessages.deletedAt),
            or(isNull(dmMessages.authorId), ne(dmMessages.authorId, me)),
            gt(dmMessages.createdAt, dmParticipants.lastReadAt),
          ),
        )
        .groupBy(dmMessages.conversationId),
      // Le dernier message de chaque conversation (DISTINCT ON, propre à Postgres).
      this.db
        .selectDistinctOn([dmMessages.conversationId], {
          conversationId: dmMessages.conversationId,
          authorId: dmMessages.authorId,
          body: dmMessages.body,
          deletedAt: dmMessages.deletedAt,
        })
        .from(dmMessages)
        .where(inArray(dmMessages.conversationId, ids))
        .orderBy(dmMessages.conversationId, desc(dmMessages.createdAt), desc(dmMessages.id)),
    ]);
    const profiles = await this.users.publicProfiles(participants.map((p) => p.userId));
    const unreadBy = new Map(unread.map((u) => [u.conversationId, u.n]));
    const lastBy = new Map(last.map((l) => [l.conversationId, l]));
    return rows.map(({ conversation: c }) => {
      const l = lastBy.get(c.id);
      return {
        id: c.id,
        title: c.title,
        others: participants.filter((p) => p.conversationId === c.id).flatMap((p) => profiles.get(p.userId) ?? []),
        lastMessageAt: c.lastMessageAt.toISOString(),
        lastMessage: l ? { authorId: l.authorId, body: l.deletedAt ? 'Message supprimé.' : l.body.slice(0, 120) } : null,
        unread: unreadBy.get(c.id) ?? 0,
      };
    });
  }

  /**
   * Écrire à quelqu'un : à deux et sans titre, on reprend la conversation
   * existante s'il y en a une ; sinon on crée la conversation (ou le groupe).
   */
  async start(ctx: UniverseContext, input: StartDmInput): Promise<DmConversation> {
    const me = ctx.member.userId;
    const others = [...new Set(input.userIds)].filter((id) => id !== me);
    if (others.length === 0) throw new BadRequestException('Choisis au moins un destinataire');
    const roles = await this.universes.roles(ctx.universe.id, others);
    if (roles.size !== others.length) throw new BadRequestException('Destinataire hors de cet univers');
    const title = others.length > 1 ? input.title?.trim() || null : null;

    let conversationId = others.length === 1 ? await this.findPair(ctx, me, others[0]!) : undefined;
    if (!conversationId) {
      // Une transaction : la conversation et ses participants existent ensemble, ou pas du tout.
      conversationId = await this.db.transaction(async (tx) => {
        const [c] = await tx.insert(dmConversations).values({ universeId: ctx.universe.id, title, createdBy: me }).returning();
        await tx.insert(dmParticipants).values([me, ...others].map((userId) => ({ conversationId: c!.id, userId })));
        return c!.id;
      });
    }
    await this.post(ctx, conversationId, input.body);
    const list = await this.conversations(ctx);
    return list.find((c) => c.id === conversationId)!;
  }

  async page(ctx: UniverseContext, conversationId: string, before?: string, limit = 50): Promise<DmMessagePage> {
    await this.findMine(ctx, conversationId);
    let cursor: SQL | undefined;
    if (before) {
      const ref = await this.db.query.dmMessages.findFirst({ where: and(eq(dmMessages.id, before), eq(dmMessages.conversationId, conversationId)) });
      if (ref) cursor = or(lt(dmMessages.createdAt, ref.createdAt), and(eq(dmMessages.createdAt, ref.createdAt), lt(dmMessages.id, ref.id)));
    }
    const rows = await this.db
      .select()
      .from(dmMessages)
      .where(and(eq(dmMessages.conversationId, conversationId), cursor))
      .orderBy(desc(dmMessages.createdAt), desc(dmMessages.id))
      .limit(limit + 1);
    return { messages: await this.toDtos(ctx.member.userId, rows.slice(0, limit).reverse()), hasMore: rows.length > limit };
  }

  async post(ctx: UniverseContext, conversationId: string, body: string): Promise<DmMessage> {
    await this.findMine(ctx, conversationId);
    const [row] = await this.db.insert(dmMessages).values({ conversationId, authorId: ctx.member.userId, body }).returning();
    await this.db.update(dmConversations).set({ lastMessageAt: row!.createdAt }).where(eq(dmConversations.id, conversationId));
    await this.markRead(ctx, conversationId);
    return this.saved(ctx, row!);
  }

  async edit(ctx: UniverseContext, conversationId: string, id: string, body: string): Promise<DmMessage> {
    const row = await this.findOwnMessage(ctx, conversationId, id);
    if (row.deletedAt) throw new ConflictException('Ce message a été supprimé');
    const [updated] = await this.db.update(dmMessages).set({ body, editedAt: new Date() }).where(eq(dmMessages.id, id)).returning();
    return this.saved(ctx, updated!);
  }

  async remove(ctx: UniverseContext, conversationId: string, id: string): Promise<DmMessage> {
    const row = await this.findOwnMessage(ctx, conversationId, id);
    const [updated] = await this.db
      .update(dmMessages)
      .set({ deletedAt: row.deletedAt ?? new Date() })
      .where(eq(dmMessages.id, id))
      .returning();
    return this.saved(ctx, updated!);
  }

  async markRead(ctx: UniverseContext, conversationId: string): Promise<void> {
    await this.findMine(ctx, conversationId);
    await this.db
      .update(dmParticipants)
      .set({ lastReadAt: sql`now()` })
      .where(and(eq(dmParticipants.conversationId, conversationId), eq(dmParticipants.userId, ctx.member.userId)));
  }

  /** Quitter un groupe. Une conversation à deux ne se quitte pas (elle se rouvrirait au prochain message). */
  async leave(ctx: UniverseContext, conversationId: string): Promise<void> {
    const c = await this.findMine(ctx, conversationId);
    const [{ n } = { n: 0 }] = await this.db
      .select({ n: count() })
      .from(dmParticipants)
      .where(eq(dmParticipants.conversationId, conversationId));
    if (!c.title && n <= 2) throw new ConflictException('On ne quitte qu’un groupe');
    await this.db
      .update(dmParticipants)
      .set({ leftAt: new Date() })
      .where(and(eq(dmParticipants.conversationId, conversationId), eq(dmParticipants.userId, ctx.member.userId)));
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  /** La conversation à deux (sans titre) entre a et b dans cet univers, s'il y en a une. */
  private async findPair(ctx: UniverseContext, a: string, b: string): Promise<string | undefined> {
    const rows = await this.db
      .select({ id: dmConversations.id })
      .from(dmConversations)
      .innerJoin(dmParticipants, eq(dmParticipants.conversationId, dmConversations.id))
      .where(and(eq(dmConversations.universeId, ctx.universe.id), isNull(dmConversations.title)))
      .groupBy(dmConversations.id)
      .having(
        and(
          eq(count(), 2),
          sql`bool_or(${dmParticipants.userId} = ${a})`,
          sql`bool_or(${dmParticipants.userId} = ${b})`,
        ),
      )
      .limit(1);
    return rows[0]?.id;
  }

  /** La conversation, si j'y participe encore ; 404 sinon (on ne révèle pas qu'elle existe). */
  private async findMine(ctx: UniverseContext, id: string): Promise<DmConversationRow> {
    const [row] = await this.db
      .select({ conversation: dmConversations })
      .from(dmConversations)
      .innerJoin(
        dmParticipants,
        and(eq(dmParticipants.conversationId, dmConversations.id), eq(dmParticipants.userId, ctx.member.userId), isNull(dmParticipants.leftAt)),
      )
      .where(and(eq(dmConversations.id, id), eq(dmConversations.universeId, ctx.universe.id)));
    if (!row) throw new NotFoundException('Conversation introuvable');
    return row.conversation;
  }

  private async findOwnMessage(ctx: UniverseContext, conversationId: string, id: string): Promise<DmMessageRow> {
    await this.findMine(ctx, conversationId);
    const row = await this.db.query.dmMessages.findFirst({ where: and(eq(dmMessages.id, id), eq(dmMessages.conversationId, conversationId)) });
    if (!row) throw new NotFoundException('Message introuvable');
    if (row.authorId !== ctx.member.userId) throw new ForbiddenException('Ce message n’est pas le tien');
    return row;
  }

  /** Relaie le message aux participants encore présents (le temps réel écoute). */
  private async saved(ctx: UniverseContext, row: DmMessageRow): Promise<DmMessage> {
    const [dto] = await this.toDtos(ctx.member.userId, [row]);
    const participants = await this.db
      .select({ userId: dmParticipants.userId })
      .from(dmParticipants)
      .where(and(eq(dmParticipants.conversationId, row.conversationId), isNull(dmParticipants.leftAt)));
    const event: DmMessageSavedEvent = { userIds: participants.map((p) => p.userId), message: { ...dto!, mine: false } };
    this.events.emit(DirectMessageEvents.saved, event);
    return dto!;
  }

  private async toDtos(me: string, rows: DmMessageRow[]): Promise<DmMessage[]> {
    const profiles = await this.users.publicProfiles(rows.flatMap((r) => (r.authorId ? [r.authorId] : [])));
    return rows.map((r) => {
      const deleted = r.deletedAt !== null;
      return {
        id: r.id,
        conversationId: r.conversationId,
        body: deleted ? '' : r.body,
        author: r.authorId ? (profiles.get(r.authorId) ?? null) : null,
        createdAt: r.createdAt.toISOString(),
        editedAt: r.editedAt?.toISOString() ?? null,
        deleted,
        mine: r.authorId === me,
      };
    });
  }
}
