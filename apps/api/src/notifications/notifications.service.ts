import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { characters, notifications, scenes, type Database, type NotificationRow } from '@kataru/db';
import type { MarkReadInput, Notification, NotificationKind, NotificationPage } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';

/** Ce qu'il faut pour créer une notification. */
export type NotifyInput = {
  universeId: string;
  userId: string;
  kind: NotificationKind;
  actorId?: string | null;
  sceneId?: string | null;
  postId?: string | null;
  characterId?: string | null;
  detail?: string | null;
};

export const NotificationEvents = {
  /** Une notification vient d'être créée (ou une réponse regroupée incrémentée). */
  created: 'notification.created',
} as const;
export type NotificationCreatedEvent = { userId: string; notification: Notification };

/**
 * Les notifications in-app : les créer, les lister, les marquer comme lues.
 *
 * Ce service ne sait pas *quand* notifier : ce sont les modules métier
 * (scènes, recrutement) qui l'appellent, depuis des listeners @OnEvent. Lui
 * s'occupe du stockage, du regroupement, et annonce chaque notification créée
 * (`notification.created`) pour que le temps réel la pousse au navigateur.
 *
 * Une exception assumée à la règle « un module ne lit pas les tables des
 * autres » : pour afficher une notification, on joint en lecture seule le titre
 * de la scène et le nom du perso. Passer par ScenesService créerait un cycle
 * (les scènes dépendent déjà des notifications).
 */
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly users: UsersService,
    private readonly events: EventEmitter2,
  ) {}

  async notify(input: NotifyInput): Promise<void> {
    if (input.actorId && input.actorId === input.userId) return; // On ne se notifie pas soi-même.
    let row: NotificationRow | undefined;
    if (input.kind === 'reply' && input.sceneId) {
      // Regroupement : une seule notification « réponse » non lue par scène.
      [row] = await this.db
        .update(notifications)
        .set({ count: sql`${notifications.count} + 1`, createdAt: new Date(), actorId: input.actorId ?? null, postId: input.postId ?? null })
        .where(
          and(
            eq(notifications.userId, input.userId),
            eq(notifications.sceneId, input.sceneId),
            eq(notifications.kind, 'reply'),
            isNull(notifications.readAt),
          ),
        )
        .returning();
    }
    row ??= (
      await this.db
        .insert(notifications)
        .values({
          universeId: input.universeId,
          userId: input.userId,
          kind: input.kind,
          actorId: input.actorId ?? null,
          sceneId: input.sceneId ?? null,
          postId: input.postId ?? null,
          characterId: input.characterId ?? null,
          detail: input.detail ?? null,
        })
        .returning()
    )[0]!;
    const [notification] = await this.toDtos([row]);
    const event: NotificationCreatedEvent = { userId: input.userId, notification: notification! };
    this.events.emit(NotificationEvents.created, event);
  }

  /** Mes 50 dernières notifications, et combien sont non lues. */
  async list(ctx: UniverseContext): Promise<NotificationPage> {
    const mine = and(eq(notifications.universeId, ctx.universe.id), eq(notifications.userId, ctx.member.userId));
    const [rows, [unread]] = await Promise.all([
      this.db.select().from(notifications).where(mine).orderBy(desc(notifications.createdAt)).limit(50),
      this.db.select({ n: count() }).from(notifications).where(and(mine, isNull(notifications.readAt))),
    ]);
    return { notifications: await this.toDtos(rows), unread: unread?.n ?? 0 };
  }

  async markRead(ctx: UniverseContext, input: MarkReadInput): Promise<NotificationPage> {
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.universeId, ctx.universe.id),
          eq(notifications.userId, ctx.member.userId),
          isNull(notifications.readAt),
          'ids' in input ? inArray(notifications.id, input.ids) : undefined,
          'sceneId' in input ? eq(notifications.sceneId, input.sceneId) : undefined,
        ),
      );
    return this.list(ctx);
  }

  private async toDtos(rows: NotificationRow[]): Promise<Notification[]> {
    if (rows.length === 0) return [];
    const sceneIds = [...new Set(rows.flatMap((r) => (r.sceneId ? [r.sceneId] : [])))];
    const characterIds = [...new Set(rows.flatMap((r) => (r.characterId ? [r.characterId] : [])))];
    const [sceneRows, characterRows, actors] = await Promise.all([
      sceneIds.length
        ? this.db.select({ id: scenes.id, title: scenes.title, locationId: scenes.locationId }).from(scenes).where(inArray(scenes.id, sceneIds))
        : [],
      characterIds.length
        ? this.db.select({ id: characters.id, name: characters.name }).from(characters).where(inArray(characters.id, characterIds))
        : [],
      this.users.publicProfiles(rows.flatMap((r) => (r.actorId ? [r.actorId] : []))),
    ]);
    const sceneById = new Map(sceneRows.map((s) => [s.id, s]));
    const characterById = new Map(characterRows.map((c) => [c.id, c]));
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      actor: r.actorId ? (actors.get(r.actorId) ?? null) : null,
      scene: r.sceneId ? (sceneById.get(r.sceneId) ?? null) : null,
      postId: r.postId,
      character: r.characterId ? (characterById.get(r.characterId) ?? null) : null,
      detail: r.detail,
      count: r.count,
      createdAt: r.createdAt.toISOString(),
      read: r.readAt !== null,
    }));
  }
}
