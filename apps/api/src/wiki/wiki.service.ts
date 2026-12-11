import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, ilike, ne, or, sql } from 'drizzle-orm';
import { wikiPages, wikiRevisions, type Database, type WikiPageRow } from '@kataru/db';
import {
  excerptAround,
  hasRole,
  type SaveWikiPageInput,
  type WikiPage,
  type WikiPageSummary,
  type WikiRevision,
  type WikiSearchResult,
} from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';

type SaveInput = Required<SaveWikiPageInput>;

/** `%` et `_` sont des jokers pour LIKE : on les échappe dans ce que tape le joueur. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Le wiki d'un univers : lu par tous les membres, écrit par le staff.
 * Chaque modification garde l'ancienne version (wiki_revisions).
 */
@Injectable()
export class WikiService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly users: UsersService,
    private readonly staffLog: StaffLogService,
  ) {}

  /** Le sommaire : toutes les pages, par catégorie puis par titre. */
  async list(ctx: UniverseContext): Promise<WikiPageSummary[]> {
    const rows = await this.db
      .select({ id: wikiPages.id, title: wikiPages.title, category: wikiPages.category, updatedAt: wikiPages.updatedAt })
      .from(wikiPages)
      .where(eq(wikiPages.universeId, ctx.universe.id))
      .orderBy(asc(wikiPages.category), asc(sql`lower(${wikiPages.title})`));
    return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
  }

  async get(ctx: UniverseContext, id: string): Promise<WikiPage> {
    return this.toDto(ctx, await this.find(ctx, id));
  }

  /** Une page par son titre (pour suivre un lien [[Titre]]), sans tenir compte de la casse. */
  async byTitle(ctx: UniverseContext, title: string): Promise<WikiPage> {
    const row = await this.db.query.wikiPages.findFirst({
      where: and(eq(wikiPages.universeId, ctx.universe.id), eq(sql`lower(${wikiPages.title})`, title.trim().toLowerCase())),
    });
    if (!row) throw new NotFoundException('Page introuvable');
    return this.toDto(ctx, row);
  }

  async create(ctx: UniverseContext, input: SaveInput): Promise<WikiPage> {
    await this.assertTitleFree(ctx, input.title);
    const [row] = await this.db
      .insert(wikiPages)
      .values({ universeId: ctx.universe.id, ...input, createdBy: ctx.member.userId, updatedBy: ctx.member.userId })
      .returning();
    await this.staffLog.record(ctx, { action: 'wiki.page.create', targetType: 'wiki_page', targetId: row!.id, targetLabel: row!.title });
    return this.toDto(ctx, row!);
  }

  async update(ctx: UniverseContext, id: string, input: SaveInput): Promise<WikiPage> {
    const before = await this.find(ctx, id);
    if (before.title === input.title && before.body === input.body && before.category === input.category) return this.toDto(ctx, before);
    await this.assertTitleFree(ctx, input.title, id);
    // L'ancienne version part dans l'historique, dans la même transaction que la mise à jour.
    const row = await this.db.transaction(async (tx) => {
      await tx.insert(wikiRevisions).values({ pageId: id, title: before.title, body: before.body, editedBy: before.updatedBy });
      const [updated] = await tx
        .update(wikiPages)
        .set({ ...input, updatedBy: ctx.member.userId, updatedAt: new Date() })
        .where(eq(wikiPages.id, id))
        .returning();
      return updated!;
    });
    await this.staffLog.record(ctx, { action: 'wiki.page.update', targetType: 'wiki_page', targetId: id, targetLabel: row.title });
    return this.toDto(ctx, row);
  }

  async remove(ctx: UniverseContext, id: string): Promise<void> {
    const row = await this.find(ctx, id);
    await this.db.delete(wikiPages).where(eq(wikiPages.id, id));
    await this.staffLog.record(ctx, { action: 'wiki.page.delete', targetType: 'wiki_page', targetId: id, targetLabel: row.title });
  }

  /** Les versions précédentes, la plus récente d'abord. */
  async revisions(ctx: UniverseContext, id: string): Promise<WikiRevision[]> {
    await this.find(ctx, id);
    const rows = await this.db.query.wikiRevisions.findMany({
      where: eq(wikiRevisions.pageId, id),
      orderBy: [desc(wikiRevisions.createdAt)],
      limit: 50,
    });
    const profiles = await this.users.publicProfiles(rows.flatMap((r) => (r.editedBy ? [r.editedBy] : [])));
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      body: r.body,
      editedBy: r.editedBy ? (profiles.get(r.editedBy) ?? null) : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /** Recherche simple dans les titres et le texte ; les titres qui correspondent d'abord. */
  async search(ctx: UniverseContext, q: string): Promise<WikiSearchResult[]> {
    const pattern = `%${likeEscape(q.trim())}%`;
    const rows = await this.db
      .select({ id: wikiPages.id, title: wikiPages.title, category: wikiPages.category, body: wikiPages.body })
      .from(wikiPages)
      .where(and(eq(wikiPages.universeId, ctx.universe.id), or(ilike(wikiPages.title, pattern), ilike(wikiPages.body, pattern))))
      .orderBy(desc(sql`${wikiPages.title} ilike ${pattern}`), asc(wikiPages.title))
      .limit(20);
    return rows.map((r) => ({ id: r.id, title: r.title, category: r.category, excerpt: excerptAround(r.body, q.trim()) }));
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  private async find(ctx: UniverseContext, id: string): Promise<WikiPageRow> {
    const row = await this.db.query.wikiPages.findFirst({ where: and(eq(wikiPages.id, id), eq(wikiPages.universeId, ctx.universe.id)) });
    if (!row) throw new NotFoundException('Page introuvable');
    return row;
  }

  private async assertTitleFree(ctx: UniverseContext, title: string, exceptId?: string): Promise<void> {
    const clash = await this.db.query.wikiPages.findFirst({
      where: and(
        eq(wikiPages.universeId, ctx.universe.id),
        eq(sql`lower(${wikiPages.title})`, title.toLowerCase()),
        exceptId ? ne(wikiPages.id, exceptId) : undefined,
      ),
    });
    if (clash) throw new ConflictException('Une page porte déjà ce titre');
  }

  private async toDto(ctx: UniverseContext, row: WikiPageRow): Promise<WikiPage> {
    const [profiles, backlinks] = await Promise.all([
      this.users.publicProfiles(row.updatedBy ? [row.updatedBy] : []),
      // Les pages qui contiennent [[Ce titre]], quelle que soit la casse.
      this.db
        .select({ id: wikiPages.id, title: wikiPages.title })
        .from(wikiPages)
        .where(and(eq(wikiPages.universeId, ctx.universe.id), ne(wikiPages.id, row.id), ilike(wikiPages.body, `%[[${likeEscape(row.title)}]]%`)))
        .orderBy(asc(wikiPages.title)),
    ]);
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      body: row.body,
      updatedAt: row.updatedAt.toISOString(),
      updatedBy: row.updatedBy ? (profiles.get(row.updatedBy) ?? null) : null,
      backlinks,
      canEdit: hasRole(ctx.member.role, 'mj'),
    };
  }
}
