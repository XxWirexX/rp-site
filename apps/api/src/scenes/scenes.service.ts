import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, count, desc, eq, exists, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { characters, sceneParticipants, scenePosts, scenes, type Database, type SceneRow } from '@kataru/db';
import { excerptAround, hasRole, type Scene, type SearchPostHit, type UpdateSceneInput } from '@kataru/shared';
import { contains } from '../common/like.js';
import { DATABASE } from '../database/database.module.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import { CharactersService } from '../characters/characters.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import type { CreateSceneBody } from './scenes.controller.js';
import { LocationsService } from './locations.service.js';
import { SceneEvents, type SceneInvitedEvent } from './scene-events.js';
import { UniversesService } from '../universes/universes.service.js';

/**
 * Les scènes : qui peut les voir, les créer, les gérer, et qui y participe.
 * Les posts eux-mêmes sont dans PostsService.
 *
 * Règle d'accès : une scène ouverte se lit par tout l'univers ; une scène
 * privée seulement par les joueurs dont un perso y participe, et par le staff.
 */
@Injectable()
export class ScenesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly staffLog: StaffLogService,
    private readonly locations: LocationsService,
    private readonly characters: CharactersService,
    private readonly users: UsersService,
    private readonly universes: UniversesService,
    private readonly events: EventEmitter2,
  ) {}

  async list(ctx: UniverseContext, filter: { locationId?: string; status?: 'ongoing' | 'ended'; mine?: boolean }): Promise<Scene[]> {
    const rows = await this.db
      .select()
      .from(scenes)
      .where(
        and(
          eq(scenes.universeId, ctx.universe.id),
          this.visibleTo(ctx),
          filter.locationId ? eq(scenes.locationId, filter.locationId) : undefined,
          filter.status ? eq(scenes.status, filter.status) : undefined,
          filter.mine ? this.iParticipate(ctx.member.userId) : undefined,
        ),
      )
      .orderBy(sql`${scenes.lastPostAt} desc nulls last`, desc(scenes.createdAt))
      .limit(200);
    return this.toDtos(ctx, rows);
  }

  /**
   * La file « à toi de répondre » : les scènes en cours où je joue, et dont
   * le dernier post du récit (hors suppressions) n'est pas de moi.
   * La sous-requête `last_author` prend, pour chaque scène, l'auteur du post le
   * plus récent ; Postgres la calcule scène par scène grâce à l'index (scene_id, created_at).
   */
  async toReply(ctx: UniverseContext): Promise<Scene[]> {
    const me = ctx.member.userId;
    const lastAuthor = sql`(
      select ${scenePosts.authorId} from ${scenePosts}
      where ${scenePosts.sceneId} = ${scenes.id}
        and ${scenePosts.kind} in ('ic', 'roll', 'narration')
        and ${scenePosts.deletedAt} is null
      order by ${scenePosts.createdAt} desc, ${scenePosts.id} desc
      limit 1
    )`;
    const rows = await this.db
      .select()
      .from(scenes)
      .where(
        and(
          eq(scenes.universeId, ctx.universe.id),
          eq(scenes.status, 'ongoing'),
          this.iParticipate(me),
          sql`${lastAuthor} is distinct from ${me}::uuid`,
          sql`${lastAuthor} is not null`,
        ),
      )
      .orderBy(sql`${scenes.lastPostAt} desc nulls last`)
      .limit(100);
    return this.toDtos(ctx, rows);
  }

  /** Nombre de scènes en cours que je peux voir, par lieu (affiché dans l'arbre). */
  async ongoingByLocation(ctx: UniverseContext): Promise<Map<string, number>> {
    const rows = await this.db
      .select({ locationId: scenes.locationId, n: count() })
      .from(scenes)
      .where(and(eq(scenes.universeId, ctx.universe.id), eq(scenes.status, 'ongoing'), this.visibleTo(ctx)))
      .groupBy(scenes.locationId);
    return new Map(rows.map((r) => [r.locationId, r.n]));
  }

  async get(ctx: UniverseContext, id: string): Promise<Scene> {
    const row = await this.findReadable(ctx, id);
    const [dto] = await this.toDtos(ctx, [row]);
    return dto!;
  }

  async create(ctx: UniverseContext, body: CreateSceneBody): Promise<Scene> {
    await this.locations.find(ctx, body.locationId);
    const opener = body.characterId ? await this.characters.findPlayable(ctx, body.characterId) : null;
    const invited = await Promise.all(
      body.inviteIds.filter((id) => id !== opener?.id).map((id) => this.characters.findInvitable(ctx, id)),
    );

    const row = await this.db.transaction(async (tx) => {
      const [scene] = await tx
        .insert(scenes)
        .values({
          universeId: ctx.universe.id,
          locationId: body.locationId,
          title: body.title,
          summary: body.summary || null,
          visibility: body.visibility,
          createdBy: ctx.member.userId,
        })
        .returning();
      const participants = [opener, ...invited].filter((c) => c !== null);
      if (participants.length > 0) {
        await tx
          .insert(sceneParticipants)
          .values(participants.map((c) => ({ sceneId: scene!.id, characterId: c.id, userId: c.ownerId })))
          .onConflictDoNothing();
      }
      return scene!;
    });
    if (invited.length > 0) this.emitInvited(ctx, row.id, invited.map((c) => c.id));
    return this.get(ctx, row.id);
  }

  /** Titre, résumé, visibilité ; terminer ou rouvrir la scène. */
  async update(ctx: UniverseContext, id: string, body: UpdateSceneInput): Promise<Scene> {
    const row = await this.findManageable(ctx, id);
    if (body.visibility === 'private' && row.visibility === 'open') {
      const [n] = await this.db.select({ n: count() }).from(sceneParticipants).where(eq(sceneParticipants.sceneId, id));
      if (n!.n === 0) throw new BadRequestException('Une scène privée a besoin d’au moins un participant');
    }
    await this.db
      .update(scenes)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(scenes.id, id));
    this.events.emit(SceneEvents.updated, { sceneId: id });
    if (body.visibility === 'private' && row.visibility === 'open') this.events.emit(SceneEvents.accessChanged, { sceneId: id });
    if (row.createdBy !== ctx.member.userId) {
      const changes = Object.entries(body).map(([k, v]) => `${k} : ${String(v)}`).join(', ');
      await this.staffLog.record(ctx, { action: 'scene.update', targetType: 'scene', targetId: id, targetLabel: row.title, detail: { changes } });
    }
    return this.get(ctx, id);
  }

  async addParticipant(ctx: UniverseContext, id: string, characterId: string): Promise<Scene> {
    await this.findManageable(ctx, id);
    const c = await this.characters.findInvitable(ctx, characterId);
    const added = await this.db
      .insert(sceneParticipants)
      .values({ sceneId: id, characterId: c.id, userId: c.ownerId })
      .onConflictDoNothing()
      .returning();
    this.events.emit(SceneEvents.updated, { sceneId: id });
    if (added.length > 0) this.emitInvited(ctx, id, [c.id]);
    return this.get(ctx, id);
  }

  /** Retirer un perso : le gestionnaire de la scène, ou le joueur du perso (quitter la scène). */
  async removeParticipant(ctx: UniverseContext, id: string, characterId: string): Promise<void> {
    const row = await this.findReadable(ctx, id);
    const participant = await this.db.query.sceneParticipants.findFirst({
      where: and(eq(sceneParticipants.sceneId, id), eq(sceneParticipants.characterId, characterId)),
    });
    if (!participant) throw new NotFoundException('Ce perso ne participe pas à la scène');
    if (participant.userId !== ctx.member.userId && !this.canManage(ctx, row)) {
      throw new ForbiddenException('Seul le créateur de la scène ou le staff peut retirer ce perso');
    }
    await this.db
      .delete(sceneParticipants)
      .where(and(eq(sceneParticipants.sceneId, id), eq(sceneParticipants.characterId, characterId)));
    this.events.emit(SceneEvents.updated, { sceneId: id });
    if (row.visibility === 'private') this.events.emit(SceneEvents.accessChanged, { sceneId: id });
    // Retirer le perso d'un autre, dans la scène d'un autre : c'est une décision du staff.
    if (participant.userId !== ctx.member.userId && row.createdBy !== ctx.member.userId) {
      const brief = (await this.characters.briefs(ctx.universe.id, [characterId])).get(characterId);
      await this.staffLog.record(ctx, { action: 'scene.participant.remove', targetType: 'scene', targetId: id, targetLabel: row.title, detail: { character: brief?.name } });
    }
  }

  // ── Utilisé par PostsService (et bientôt par le temps réel) ───────────────

  isStaff(ctx: UniverseContext): boolean {
    return hasRole(ctx.member.role, 'mj');
  }

  canManage(ctx: UniverseContext, row: SceneRow): boolean {
    return this.isStaff(ctx) || row.createdBy === ctx.member.userId;
  }

  /** Recherche : les scènes lisibles dont le titre contient `q`, les plus actives d'abord. */
  async search(ctx: UniverseContext, q: string, limit = 10): Promise<Scene[]> {
    const rows = await this.db
      .select()
      .from(scenes)
      .where(and(eq(scenes.universeId, ctx.universe.id), this.visibleTo(ctx), ilike(scenes.title, contains(q))))
      .orderBy(sql`${scenes.lastPostAt} desc nulls last`)
      .limit(limit);
    return this.toDtos(ctx, rows);
  }

  /**
   * Recherche dans le texte des posts (récit et HRP, hors jets et suppressions),
   * seulement dans les scènes que je peux lire. Les plus récents d'abord.
   */
  async searchPosts(ctx: UniverseContext, q: string, limit = 15): Promise<SearchPostHit[]> {
    const rows = await this.db
      .select({
        id: scenePosts.id,
        sceneId: scenes.id,
        locationId: scenes.locationId,
        sceneTitle: scenes.title,
        kind: scenePosts.kind,
        body: scenePosts.body,
        npcName: scenePosts.npcName,
        characterName: characters.name,
        createdAt: scenePosts.createdAt,
      })
      .from(scenePosts)
      .innerJoin(scenes, eq(scenes.id, scenePosts.sceneId))
      .leftJoin(characters, eq(characters.id, scenePosts.characterId))
      .where(
        and(
          eq(scenes.universeId, ctx.universe.id),
          this.visibleTo(ctx),
          isNull(scenePosts.deletedAt),
          inArray(scenePosts.kind, ['ic', 'ooc', 'narration']),
          ilike(scenePosts.body, contains(q)),
        ),
      )
      .orderBy(desc(scenePosts.createdAt))
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      sceneId: r.sceneId,
      locationId: r.locationId,
      sceneTitle: r.sceneTitle,
      author: r.kind === 'narration' ? (r.npcName ?? 'Narrateur') : r.kind === 'ooc' ? 'HRP' : (r.characterName ?? 'Perso supprimé'),
      excerpt: excerptAround(r.body, q.trim(), 60),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /** La scène, si je peux la lire ; sinon 404 (on ne révèle pas qu'une scène privée existe). */
  async findReadable(ctx: UniverseContext, id: string): Promise<SceneRow> {
    const [row] = await this.db
      .select()
      .from(scenes)
      .where(and(eq(scenes.id, id), eq(scenes.universeId, ctx.universe.id), this.visibleTo(ctx)));
    if (!row) throw new NotFoundException('Scène introuvable');
    return row;
  }

  /** L'univers d'une scène, sans contrôle d'accès (le gateway s'en sert pour bâtir le contexte). */
  async universeIdOf(sceneId: string): Promise<string | undefined> {
    const [row] = await this.db.select({ universeId: scenes.universeId }).from(scenes).where(eq(scenes.id, sceneId));
    return row?.universeId;
  }

  /** Inscrit un perso comme participant (quand il poste dans une scène ouverte). */
  async join(sceneId: string, characterId: string, userId: string): Promise<void> {
    await this.db.insert(sceneParticipants).values({ sceneId, characterId, userId }).onConflictDoNothing();
  }

  async isParticipant(sceneId: string, userId: string): Promise<boolean> {
    const found = await this.db.query.sceneParticipants.findFirst({
      where: and(eq(sceneParticipants.sceneId, sceneId), eq(sceneParticipants.userId, userId)),
    });
    return Boolean(found);
  }

  /** Les joueurs, parmi `userIds`, qui peuvent lire cette scène (pour ne pas notifier hors de la scène privée). */
  async readers(sceneId: string, universeId: string, userIds: string[]): Promise<Set<string>> {
    const unique = [...new Set(userIds)];
    if (unique.length === 0) return new Set();
    const scene = await this.db.query.scenes.findFirst({ where: eq(scenes.id, sceneId) });
    if (!scene) return new Set();
    if (scene.visibility === 'open') return new Set(unique);
    const [participants, roles] = await Promise.all([
      this.db
        .selectDistinct({ userId: sceneParticipants.userId })
        .from(sceneParticipants)
        .where(and(eq(sceneParticipants.sceneId, sceneId), inArray(sceneParticipants.userId, unique))),
      this.universes.roles(universeId, unique),
    ]);
    const ok = new Set(participants.map((p) => p.userId));
    for (const [userId, role] of roles) if (hasRole(role, 'mj')) ok.add(userId);
    return ok;
  }

  /** Les joueurs qui ont un perso dans la scène. */
  async participantUserIds(sceneId: string): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ userId: sceneParticipants.userId })
      .from(sceneParticipants)
      .where(eq(sceneParticipants.sceneId, sceneId));
    return rows.map((r) => r.userId);
  }

  async touch(sceneId: string, at: Date): Promise<void> {
    await this.db.update(scenes).set({ lastPostAt: at }).where(eq(scenes.id, sceneId));
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  private emitInvited(ctx: UniverseContext, sceneId: string, characterIds: string[]) {
    const event: SceneInvitedEvent = { universeId: ctx.universe.id, sceneId, actorId: ctx.member.userId, characterIds };
    this.events.emit(SceneEvents.invited, event);
  }

  /** « J'ai un perso dans cette scène », en sous-requête. */
  private iParticipate(userId: string): SQL {
    return exists(
      this.db
        .select({ one: sql`1` })
        .from(sceneParticipants)
        .where(and(eq(sceneParticipants.sceneId, scenes.id), eq(sceneParticipants.userId, userId))),
    );
  }

  private async findManageable(ctx: UniverseContext, id: string): Promise<SceneRow> {
    const row = await this.findReadable(ctx, id);
    if (!this.canManage(ctx, row)) throw new ForbiddenException('Seul le créateur de la scène ou le staff peut la gérer');
    return row;
  }

  /**
   * La condition SQL « je peux voir cette scène ». `exists(...)` devient une
   * sous-requête : pas besoin de charger la liste des participants en mémoire.
   */
  private visibleTo(ctx: UniverseContext): SQL | undefined {
    if (this.isStaff(ctx)) return undefined;
    return or(eq(scenes.visibility, 'open'), this.iParticipate(ctx.member.userId));
  }

  private async toDtos(ctx: UniverseContext, rows: SceneRow[]): Promise<Scene[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [participantRows, postCounts, creators] = await Promise.all([
      this.db.select().from(sceneParticipants).where(inArray(sceneParticipants.sceneId, ids)).orderBy(sceneParticipants.joinedAt),
      this.db
        .select({ sceneId: scenePosts.sceneId, n: count() })
        .from(scenePosts)
        .where(and(inArray(scenePosts.sceneId, ids), inArray(scenePosts.kind, ['ic', 'roll', 'narration']), isNull(scenePosts.deletedAt)))
        .groupBy(scenePosts.sceneId),
      this.users.publicProfiles(rows.map((r) => r.createdBy).filter((id): id is string => id !== null)),
    ]);
    const briefs = await this.characters.briefs(ctx.universe.id, participantRows.map((p) => p.characterId));
    const counts = new Map(postCounts.map((c) => [c.sceneId, c.n]));

    return rows.map((r) => ({
      id: r.id,
      locationId: r.locationId,
      title: r.title,
      summary: r.summary,
      visibility: r.visibility,
      status: r.status,
      createdBy: r.createdBy ? (creators.get(r.createdBy) ?? null) : null,
      participants: participantRows
        .filter((p) => p.sceneId === r.id)
        .map((p) => briefs.get(p.characterId))
        .filter((b) => b !== undefined),
      postCount: counts.get(r.id) ?? 0,
      lastPostAt: r.lastPostAt?.toISOString() ?? null,
      createdAt: r.createdAt.toISOString(),
      canManage: this.canManage(ctx, r),
    }));
  }
}
