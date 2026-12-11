import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomInt } from 'node:crypto';
import { and, asc, desc, eq, inArray, lt, or, type SQL } from 'drizzle-orm';
import { scenePostRevisions, scenePosts, type Database, type DiceRollJson, type ScenePostRow } from '@kataru/db';
import { findMentions, parseDice, type Post, type PostPage, type PostRevision } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import { CharactersService } from '../characters/characters.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import type { CreatePostBody } from './posts.controller.js';
import { SceneEvents, type PostSavedEvent } from './scene-events.js';
import { ScenesService } from './scenes.service.js';

/** Le récit (posts en jeu et jets de dés) ou les coulisses HRP. */
export type Channel = 'story' | 'ooc';
const KINDS: Record<Channel, Array<ScenePostRow['kind']>> = { story: ['ic', 'roll', 'narration'], ooc: ['ooc'] };

/**
 * Les posts d'une scène : le fil persistant qui sert le RP asynchrone.
 * Toute vérification d'accès passe par ScenesService.findReadable.
 */
@Injectable()
export class PostsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly staffLog: StaffLogService,
    private readonly scenes: ScenesService,
    private readonly characters: CharactersService,
    private readonly users: UsersService,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * Une page de posts, du plus ancien au plus récent. Sans `before`, ce sont
   * les derniers posts ; avec `before` (id d'un post), ceux qui le précèdent.
   * Pagination « par curseur » : stable même si de nouveaux posts arrivent.
   */
  async page(ctx: UniverseContext, sceneId: string, channel: Channel, before?: string, limit = 50): Promise<PostPage> {
    await this.scenes.findReadable(ctx, sceneId);
    let cursor: SQL | undefined;
    if (before) {
      const ref = await this.db.query.scenePosts.findFirst({
        where: and(eq(scenePosts.id, before), eq(scenePosts.sceneId, sceneId)),
      });
      if (!ref) throw new BadRequestException('Curseur inconnu');
      // (createdAt, id) < (ref.createdAt, ref.id) : départage deux posts de la même milliseconde.
      cursor = or(
        lt(scenePosts.createdAt, ref.createdAt),
        and(eq(scenePosts.createdAt, ref.createdAt), lt(scenePosts.id, ref.id)),
      );
    }
    const rows = await this.db
      .select()
      .from(scenePosts)
      .where(and(eq(scenePosts.sceneId, sceneId), inArray(scenePosts.kind, KINDS[channel]), cursor))
      .orderBy(desc(scenePosts.createdAt), desc(scenePosts.id))
      .limit(limit + 1);
    const hasMore = rows.length > limit;
    const posts = await this.toDtos(ctx, rows.slice(0, limit).reverse());
    return { posts, hasMore };
  }

  async create(ctx: UniverseContext, sceneId: string, body: CreatePostBody): Promise<Post> {
    const scene = await this.scenes.findReadable(ctx, sceneId);
    if (scene.status === 'ended' && body.kind !== 'ooc') {
      throw new ConflictException('Cette scène est terminée : seules les coulisses restent ouvertes');
    }

    if (body.kind === 'narration' && !this.scenes.isStaff(ctx)) {
      throw new ForbiddenException('Seul le staff peut écrire en narrateur ou en PNJ');
    }
    const characterId = body.kind === 'ooc' || body.kind === 'narration' ? null : body.characterId;
    if (characterId) {
      const c = await this.characters.findPlayable(ctx, characterId);
      // Scène privée : il faut déjà y être (avec n'importe lequel de ses persos).
      if (scene.visibility === 'private' && !this.scenes.isStaff(ctx) && !(await this.scenes.isParticipant(sceneId, c.ownerId))) {
        throw new ForbiddenException('Cette scène est privée : il faut y être invité');
      }
      await this.scenes.join(sceneId, c.id, c.ownerId);
    } else if (body.kind === 'ic') {
      throw new BadRequestException('Un post en jeu s’écrit en tant que perso');
    }

    const text = body.kind === 'roll' ? body.label : body.body;
    const mentions = body.kind === 'roll' ? [] : await this.mentionsIn(ctx, text);
    const [row] = await this.db
      .insert(scenePosts)
      .values({
        sceneId,
        authorId: ctx.member.userId,
        characterId,
        kind: body.kind,
        body: text,
        roll: body.kind === 'roll' ? rollDice(body.formula) : null,
        npcName: body.kind === 'narration' ? body.npcName || null : null,
        mentions,
      })
      .returning();
    if (body.kind !== 'ooc') await this.scenes.touch(sceneId, row!.createdAt);
    // Un nouveau perso a rejoint ? L'en-tête de la scène (participants) change.
    if (characterId) this.events.emit(SceneEvents.updated, { sceneId });
    return this.saved(ctx, row!, { created: true, newMentions: mentions });
  }

  /** Les persos mentionnés (@Nom) dans un texte : validés, actifs, de cet univers. */
  private async mentionsIn(ctx: UniverseContext, text: string): Promise<string[]> {
    if (!text.includes('@')) return [];
    return findMentions(text, await this.characters.mentionable(ctx.universe.id)).map((c) => c.id);
  }

  /** Modifier son post. L'ancien texte part dans l'historique. */
  async update(ctx: UniverseContext, sceneId: string, postId: string, text: string): Promise<Post> {
    const post = await this.find(ctx, sceneId, postId);
    if (post.authorId !== ctx.member.userId) throw new ForbiddenException('Ce post n’est pas le tien');
    if (post.kind === 'roll') throw new BadRequestException('Un jet de dés ne se modifie pas');
    if (post.deletedAt) throw new ConflictException('Ce post a été supprimé');
    if (post.body === text) return (await this.toDtos(ctx, [post]))[0]!;

    const mentions = await this.mentionsIn(ctx, text);
    const row = await this.db.transaction(async (tx) => {
      await tx.insert(scenePostRevisions).values({ postId, body: post.body });
      const [updated] = await tx
        .update(scenePosts)
        .set({ body: text, editedAt: new Date(), mentions })
        .where(eq(scenePosts.id, postId))
        .returning();
      return updated!;
    });
    return this.saved(ctx, row, { created: false, newMentions: mentions.filter((id) => !post.mentions.includes(id)) });
  }

  /** Supprimer un post (son auteur ou le staff). Le texte reste en base pour la modération. */
  async remove(ctx: UniverseContext, sceneId: string, postId: string): Promise<Post> {
    const post = await this.find(ctx, sceneId, postId);
    if (post.authorId !== ctx.member.userId && !this.scenes.isStaff(ctx)) {
      throw new ForbiddenException('Ce post n’est pas le tien');
    }
    const [row] = await this.db
      .update(scenePosts)
      .set({ deletedAt: post.deletedAt ?? new Date() })
      .where(eq(scenePosts.id, postId))
      .returning();
    if (post.authorId !== ctx.member.userId && !post.deletedAt) {
      const [scene, author] = await Promise.all([
        this.scenes.findReadable(ctx, sceneId),
        post.authorId ? this.users.publicProfiles([post.authorId]) : new Map(),
      ]);
      const who = post.authorId ? author.get(post.authorId) : undefined;
      await this.staffLog.record(ctx, {
        action: 'post.delete',
        targetType: 'post',
        targetId: postId,
        targetLabel: who ? `@${who.username}` : null,
        detail: { scene: scene.title, excerpt: post.body.slice(0, 200) },
      });
    }
    return this.saved(ctx, row!, { created: false, newMentions: [] });
  }

  /**
   * Après chaque écriture : renvoie le post à son auteur, et annonce-le aux
   * autres (le temps réel écoute). La version diffusée est « neutre » : sans
   * les droits de l'auteur, que chaque navigateur recalcule (forViewer).
   */
  private async saved(ctx: UniverseContext, row: ScenePostRow, what: Pick<PostSavedEvent, 'created' | 'newMentions'>): Promise<Post> {
    const [dto] = await this.toDtos(ctx, [row]);
    const event: PostSavedEvent = { post: { ...dto!, canEdit: false, canDelete: false }, universeId: ctx.universe.id, ...what };
    this.events.emit(SceneEvents.postSaved, event);
    return dto!;
  }

  /** Versions précédentes d'un post : pour son auteur et le staff. */
  async revisions(ctx: UniverseContext, sceneId: string, postId: string): Promise<PostRevision[]> {
    const post = await this.find(ctx, sceneId, postId);
    if (post.authorId !== ctx.member.userId && !this.scenes.isStaff(ctx)) {
      throw new ForbiddenException('Historique réservé à l’auteur et au staff');
    }
    const rows = await this.db.query.scenePostRevisions.findMany({
      where: eq(scenePostRevisions.postId, postId),
      orderBy: asc(scenePostRevisions.replacedAt),
    });
    return rows.map((r) => ({ body: r.body, replacedAt: r.replacedAt.toISOString() }));
  }

  private async find(ctx: UniverseContext, sceneId: string, postId: string): Promise<ScenePostRow> {
    await this.scenes.findReadable(ctx, sceneId);
    const post = await this.db.query.scenePosts.findFirst({
      where: and(eq(scenePosts.id, postId), eq(scenePosts.sceneId, sceneId)),
    });
    if (!post) throw new NotFoundException('Post introuvable');
    return post;
  }

  async toDtos(ctx: UniverseContext, rows: ScenePostRow[]): Promise<Post[]> {
    const [authors, briefs] = await Promise.all([
      this.users.publicProfiles(rows.map((r) => r.authorId).filter((id): id is string => id !== null)),
      this.characters.briefs(ctx.universe.id, [
        ...rows.map((r) => r.characterId).filter((id): id is string => id !== null),
        ...rows.flatMap((r) => (r.deletedAt ? [] : r.mentions)),
      ]),
    ]);
    const staff = this.scenes.isStaff(ctx);
    return rows.map((r) => {
      const mine = r.authorId === ctx.member.userId;
      const deleted = r.deletedAt !== null;
      return {
        id: r.id,
        sceneId: r.sceneId,
        kind: r.kind,
        body: deleted ? '' : r.body,
        roll: deleted ? null : r.roll,
        author: r.authorId ? (authors.get(r.authorId) ?? null) : null,
        character: r.characterId ? (briefs.get(r.characterId) ?? null) : null,
        npcName: r.npcName,
        mentions: deleted ? [] : r.mentions.flatMap((id) => briefs.get(id) ?? []),
        createdAt: r.createdAt.toISOString(),
        editedAt: r.editedAt?.toISOString() ?? null,
        deleted,
        canEdit: mine && !deleted && r.kind !== 'roll',
        canDelete: (mine || staff) && !deleted,
      };
    });
  }
}

/**
 * Le tirage, fait ici et nulle part ailleurs : le joueur n'envoie que la
 * formule, le résultat est enregistré tel quel et ne peut plus être modifié.
 * `crypto.randomInt` est un vrai aléa cryptographique (pas Math.random).
 */
export function rollDice(formula: string): DiceRollJson {
  const dice = parseDice(formula);
  if (!dice) throw new BadRequestException('Formule de dés invalide');
  const rolls = Array.from({ length: dice.count }, () => randomInt(1, dice.faces + 1));
  const total = rolls.reduce((a, b) => a + b, 0) + dice.modifier;
  return { formula: dice.text, rolls, modifier: dice.modifier, total };
}
