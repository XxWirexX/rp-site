import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { reports, sanctions, scenePosts, scenes, type Database, type ReportRow, type SanctionRow } from '@kataru/db';
import { hasRole, type CreateSanctionInput, type HandleReportInput, type Report, type Sanction } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { CharactersService } from '../characters/characters.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PostsService } from '../scenes/posts.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';
import { StaffLogService } from './staff-log.service.js';

/**
 * La modération : les signalements de posts et les sanctions.
 *
 * Pour montrer au staff un post signalé, on lit `scene_posts` directement :
 * PostsService masque le texte des posts supprimés, alors que le staff doit
 * pouvoir relire ce qui a été signalé, même après suppression.
 */
@Injectable()
export class ModerationService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly staffLog: StaffLogService,
    private readonly posts: PostsService,
    private readonly universes: UniversesService,
    private readonly users: UsersService,
    private readonly characters: CharactersService,
    private readonly notifications: NotificationsService,
  ) {}

  // ── Signalements ───────────────────────────────────────────────────────────

  /** Un joueur signale un post. Le staff est prévenu. */
  async report(ctx: UniverseContext, sceneId: string, postId: string, reason: string): Promise<void> {
    const post = await this.posts.find(ctx, sceneId, postId); // 404 si je ne peux pas lire la scène
    if (post.deletedAt) throw new ConflictException('Ce post a déjà été supprimé');
    if (post.authorId === ctx.member.userId) throw new BadRequestException('Tu ne peux pas signaler ton propre post');
    const already = await this.db.query.reports.findFirst({
      where: and(eq(reports.postId, postId), eq(reports.reporterId, ctx.member.userId), eq(reports.status, 'open')),
    });
    if (already) throw new ConflictException('Tu as déjà signalé ce post : le staff va le regarder');

    await this.db.insert(reports).values({ universeId: ctx.universe.id, postId, reporterId: ctx.member.userId, reason });
    const staff = (await this.universes.members(ctx.universe.id)).filter((m) => hasRole(m.role, 'mj'));
    for (const m of staff) {
      await this.notifications.notify({ universeId: ctx.universe.id, userId: m.userId, kind: 'report', actorId: ctx.member.userId, sceneId, postId });
    }
  }

  async list(ctx: UniverseContext, status: 'open' | 'handled'): Promise<Report[]> {
    const rows = await this.db
      .select()
      .from(reports)
      .where(and(eq(reports.universeId, ctx.universe.id), status === 'open' ? eq(reports.status, 'open') : inArray(reports.status, ['resolved', 'dismissed'])))
      .orderBy(status === 'open' ? reports.createdAt : desc(reports.handledAt))
      .limit(100);
    return this.toDtos(ctx, rows);
  }

  /**
   * Traiter un signalement : supprimer le post (et clore tous les signalements
   * ouverts sur ce post), ou le classer sans suite.
   */
  async handle(ctx: UniverseContext, id: string, { action, note }: HandleReportInput): Promise<Report[]> {
    const report = await this.db.query.reports.findFirst({ where: and(eq(reports.id, id), eq(reports.universeId, ctx.universe.id)) });
    if (!report) throw new NotFoundException('Signalement introuvable');
    if (report.status !== 'open') throw new ConflictException('Ce signalement a déjà été traité');
    const post = await this.db.query.scenePosts.findFirst({ where: eq(scenePosts.id, report.postId) });
    if (!post) throw new NotFoundException('Post introuvable');

    const handled = { handledBy: ctx.member.userId, handledAt: new Date(), note: note || null };
    if (action === 'delete_post') {
      // PostsService.remove écrit déjà « post supprimé » au journal du staff.
      await this.posts.remove(ctx, post.sceneId, post.id);
      await this.db
        .update(reports)
        .set({ ...handled, status: 'resolved' })
        .where(and(eq(reports.postId, post.id), eq(reports.status, 'open')));
    } else {
      await this.db.update(reports).set({ ...handled, status: 'dismissed' }).where(eq(reports.id, id));
      const author = post.authorId ? (await this.users.publicProfiles([post.authorId])).get(post.authorId) : undefined;
      await this.staffLog.record(ctx, {
        action: 'report.dismiss',
        targetType: 'post',
        targetId: post.id,
        targetLabel: author ? `@${author.username}` : null,
        detail: { reason: report.reason, note },
      });
    }
    return this.list(ctx, 'open');
  }

  // ── Sanctions ──────────────────────────────────────────────────────────────

  async sanction(ctx: UniverseContext, input: CreateSanctionInput): Promise<Sanction[]> {
    if (input.userId === ctx.member.userId) throw new BadRequestException('Tu ne peux pas te sanctionner toi-même');
    const member = await this.universes.getMember(ctx.universe.id, input.userId);
    if (!member) throw new NotFoundException('Ce joueur n’est pas membre de l’univers');
    if (hasRole(member.role, 'mj')) throw new BadRequestException('On ne sanctionne pas un membre du staff : un admin doit d’abord le rendre joueur');

    const until = input.kind === 'suspension' ? new Date(Date.now() + input.days! * 24 * 3600 * 1000) : null;
    await this.db.insert(sanctions).values({
      universeId: ctx.universe.id,
      userId: input.userId,
      kind: input.kind,
      reason: input.reason,
      until,
      issuedBy: ctx.member.userId,
      reportId: input.reportId ?? null,
    });
    if (until && (!member.suspendedUntil || member.suspendedUntil < until)) {
      await this.universes.setSuspendedUntil(ctx.universe.id, input.userId, until);
    }

    await this.notifications.notify({
      universeId: ctx.universe.id,
      userId: input.userId,
      kind: input.kind,
      actorId: ctx.member.userId,
      // La date de fin n'est pas figée dans le texte : le navigateur l'affiche dans le fuseau du joueur (bandeau).
      detail: input.reason,
    });
    const profile = (await this.users.publicProfiles([input.userId])).get(input.userId);
    await this.staffLog.record(ctx, {
      action: `sanction.${input.kind}`,
      targetType: 'user',
      targetId: input.userId,
      targetLabel: profile ? `@${profile.username}` : null,
      detail: { reason: input.reason, days: input.days },
    });
    return this.sanctions(ctx, input.userId);
  }

  async sanctions(ctx: UniverseContext, userId: string): Promise<Sanction[]> {
    const rows = await this.db.query.sanctions.findMany({
      where: and(eq(sanctions.universeId, ctx.universe.id), eq(sanctions.userId, userId)),
      orderBy: desc(sanctions.createdAt),
    });
    const issuers = await this.users.publicProfiles(rows.flatMap((r) => (r.issuedBy ? [r.issuedBy] : [])));
    return rows.map((r) => this.toSanction(r, issuers));
  }

  /** Lever une suspension avant son terme. Le joueur reste suspendu si une autre suspension court encore. */
  async lift(ctx: UniverseContext, id: string): Promise<Sanction[]> {
    const row = await this.db.query.sanctions.findFirst({ where: and(eq(sanctions.id, id), eq(sanctions.universeId, ctx.universe.id)) });
    if (!row) throw new NotFoundException('Sanction introuvable');
    if (row.kind !== 'suspension' || row.liftedAt || !row.until || row.until < new Date()) {
      throw new ConflictException('Il n’y a pas de suspension en cours à lever');
    }
    await this.db.update(sanctions).set({ liftedAt: new Date() }).where(eq(sanctions.id, id));

    const others = await this.db.query.sanctions.findMany({
      where: and(eq(sanctions.universeId, ctx.universe.id), eq(sanctions.userId, row.userId), eq(sanctions.kind, 'suspension'), isNull(sanctions.liftedAt)),
    });
    const latest = others.map((s) => s.until).filter((d): d is Date => d !== null && d > new Date()).sort((a, b) => b.getTime() - a.getTime())[0];
    await this.universes.setSuspendedUntil(ctx.universe.id, row.userId, latest ?? null);

    const profile = (await this.users.publicProfiles([row.userId])).get(row.userId);
    await this.staffLog.record(ctx, { action: 'sanction.lift', targetType: 'user', targetId: row.userId, targetLabel: profile ? `@${profile.username}` : null });
    return this.sanctions(ctx, row.userId);
  }

  /** Nombre d'avertissements par joueur (affiché dans la liste des membres). */
  async warningCounts(universeId: string): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ userId: sanctions.userId })
      .from(sanctions)
      .where(and(eq(sanctions.universeId, universeId), eq(sanctions.kind, 'warning')));
    const map = new Map<string, number>();
    for (const r of rows) map.set(r.userId, (map.get(r.userId) ?? 0) + 1);
    return map;
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  private toSanction(r: SanctionRow, issuers: Map<string, { id: string; username: string; displayName: string }>): Sanction {
    return {
      id: r.id,
      kind: r.kind,
      reason: r.reason,
      until: r.until?.toISOString() ?? null,
      issuedBy: r.issuedBy ? (issuers.get(r.issuedBy) ?? null) : null,
      createdAt: r.createdAt.toISOString(),
      liftedAt: r.liftedAt?.toISOString() ?? null,
      active: r.kind === 'suspension' && !r.liftedAt && r.until !== null && r.until > new Date(),
    };
  }

  private async toDtos(ctx: UniverseContext, rows: ReportRow[]): Promise<Report[]> {
    if (rows.length === 0) return [];
    const posts = await this.db
      .select({ post: scenePosts, sceneTitle: scenes.title, locationId: scenes.locationId })
      .from(scenePosts)
      .innerJoin(scenes, eq(scenes.id, scenePosts.sceneId))
      .where(inArray(scenePosts.id, [...new Set(rows.map((r) => r.postId))]));
    const byId = new Map(posts.map((p) => [p.post.id, p]));
    const userIds = [...rows.flatMap((r) => [r.reporterId, r.handledBy]), ...posts.map((p) => p.post.authorId)].filter((x): x is string => x !== null);
    const [profiles, briefs] = await Promise.all([
      this.users.publicProfiles(userIds),
      this.characters.briefs(ctx.universe.id, posts.flatMap((p) => (p.post.characterId ? [p.post.characterId] : []))),
    ]);
    const profile = (id: string | null) => (id ? (profiles.get(id) ?? null) : null);
    return rows.flatMap((r) => {
      const p = byId.get(r.postId);
      if (!p) return [];
      return [
        {
          id: r.id,
          reason: r.reason,
          status: r.status,
          reporter: profile(r.reporterId),
          createdAt: r.createdAt.toISOString(),
          handledBy: profile(r.handledBy),
          note: r.note,
          post: {
            id: p.post.id,
            sceneId: p.post.sceneId,
            sceneTitle: p.sceneTitle,
            locationId: p.locationId,
            kind: p.post.kind,
            body: p.post.body,
            author: profile(p.post.authorId),
            speaker: p.post.npcName ?? (p.post.characterId ? (briefs.get(p.post.characterId)?.name ?? null) : p.post.kind === 'narration' ? 'Narrateur' : null),
            deleted: p.post.deletedAt !== null,
          },
        },
      ];
    });
  }
}
