import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, ilike, inArray, like, or } from 'drizzle-orm';
import { universeMembers, universes, type Database, type UniverseMember, type UniverseRow } from '@kataru/db';
import {
  sheetTemplateSchema,
  type SheetTemplate,
  type CreateUniverseInput,
  type Universe,
  type UniverseSummary,
  type UniverseView,
  type UpdateUniverseInput,
} from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from './universe-context.js';

/** Slug de l'univers historique (créé par la migration 0002), pris quand le front n'en précise pas. */
export const DEFAULT_UNIVERSE = 'default';

/**
 * Tout ce qui lit ou écrit `universes` et `universe_members`.
 * Les autres modules (personnages aujourd'hui, scènes demain) passent par ici.
 */
@Injectable()
export class UniversesService {
  /** Univers dont on sait déjà qu'ils ont un admin : évite une requête à chaque appel. */
  private readonly withAdmin = new Set<string>();

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly users: UsersService,
  ) {}

  async getDefault(): Promise<UniverseRow> {
    const found = await this.db.query.universes.findFirst({ where: eq(universes.slug, DEFAULT_UNIVERSE) });
    if (found) return found;
    // Filet de sécurité si la ligne a été supprimée à la main.
    await this.db.insert(universes).values({ slug: DEFAULT_UNIVERSE, name: 'Kataru' }).onConflictDoNothing();
    return (await this.db.query.universes.findFirst({ where: eq(universes.slug, DEFAULT_UNIVERSE) }))!;
  }

  /** L'univers désigné par son slug (en-tête x-kataru-universe), ou l'univers historique. */
  async findBySlug(slug: string | undefined): Promise<UniverseRow> {
    if (!slug || slug === DEFAULT_UNIVERSE) return this.getDefault();
    const found = await this.db.query.universes.findFirst({ where: eq(universes.slug, slug) });
    if (!found) throw new NotFoundException('Univers introuvable');
    return found;
  }

  async findById(id: string): Promise<UniverseRow | undefined> {
    return this.db.query.universes.findFirst({ where: eq(universes.id, id) });
  }

  /**
   * Le catalogue : tous les univers, avec leur nombre de membres et mon rôle.
   * Les miens d'abord, puis les autres par nom.
   */
  async catalog(userId: string): Promise<UniverseSummary[]> {
    await this.getDefault(); // l'univers historique existe toujours
    const rows = await this.db.select().from(universes).orderBy(asc(universes.name));
    const counts = await this.db
      .select({ universeId: universeMembers.universeId, n: count() })
      .from(universeMembers)
      .groupBy(universeMembers.universeId);
    const mine = await this.db
      .select({ universeId: universeMembers.universeId, role: universeMembers.role })
      .from(universeMembers)
      .where(eq(universeMembers.userId, userId));
    const countOf = new Map(counts.map((c) => [c.universeId, c.n]));
    const roleOf = new Map(mine.map((m) => [m.universeId, m.role]));
    const list = rows.map((u) => ({
      id: u.id,
      slug: u.slug,
      name: u.name,
      description: u.description,
      memberCount: countOf.get(u.id) ?? 0,
      myRole: roleOf.get(u.id) ?? null,
    }));
    return [...list.filter((u) => u.myRole), ...list.filter((u) => !u.myRole)];
  }

  /**
   * Crée un univers : son créateur en devient l'admin. Le modèle de fiche,
   * les lieux et les persos partent de zéro, propres à cet univers.
   */
  async create(userId: string, input: CreateUniverseInput): Promise<UniverseRow> {
    // Deux univers du même nom seraient indiscernables dans le catalogue.
    const [homonym] = await this.db.select({ id: universes.id }).from(universes).where(ilike(universes.name, input.name.replace(/[\\%_]/g, '\\$&')));
    if (homonym) throw new ConflictException('Un univers porte déjà ce nom');
    const slug = await this.freeSlug(slugify(input.name));
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(universes)
        .values({ slug, name: input.name, description: input.description ?? null })
        .returning();
      await tx.insert(universeMembers).values({ universeId: row!.id, userId, role: 'admin' });
      this.withAdmin.add(row!.id);
      return row!;
    });
  }

  /** « wire », puis « wire-2 », « wire-3 »… le premier libre. */
  private async freeSlug(base: string): Promise<string> {
    const taken = new Set(
      (
        await this.db
          .select({ slug: universes.slug })
          .from(universes)
          .where(or(eq(universes.slug, base), like(universes.slug, `${base}-%`)))
      ).map((r) => r.slug),
    );
    if (!taken.has(base) && base !== DEFAULT_UNIVERSE) return base;
    for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  }

  /** Rejoindre un univers (bouton « Rejoindre » du catalogue). */
  async join(slug: string, userId: string): Promise<UniverseRow> {
    const universe = await this.findBySlug(slug);
    await this.ensureMember(universe.id, userId);
    return universe;
  }

  /**
   * Inscrit le joueur dans l'univers (s'il n'y est pas) et renvoie sa place.
   * Tant que l'univers n'a pas d'admin, le plus ancien compte de Kataru le devient :
   * c'est ainsi que le créateur du site récupère les droits sur l'univers
   * historique sans configuration (un univers créé a toujours son admin).
   */
  async ensureMember(universeId: string, userId: string): Promise<UniverseMember> {
    await this.db.insert(universeMembers).values({ universeId, userId }).onConflictDoNothing();
    const member = (await this.db.query.universeMembers.findFirst({
      where: and(eq(universeMembers.universeId, universeId), eq(universeMembers.userId, userId)),
    }))!;
    if (member.role === 'admin' || this.withAdmin.has(universeId)) return member;

    const admin = await this.db.query.universeMembers.findFirst({
      where: and(eq(universeMembers.universeId, universeId), eq(universeMembers.role, 'admin')),
    });
    if (admin) {
      this.withAdmin.add(universeId);
      return member;
    }
    if ((await this.users.findOldestId()) !== userId) return member;

    const [promoted] = await this.db
      .update(universeMembers)
      .set({ role: 'admin' })
      .where(and(eq(universeMembers.universeId, universeId), eq(universeMembers.userId, userId)))
      .returning();
    this.withAdmin.add(universeId);
    return promoted!;
  }

  /** La place d'un joueur dans l'univers, sans l'y inscrire. */
  async getMember(universeId: string, userId: string): Promise<UniverseMember | undefined> {
    return this.db.query.universeMembers.findFirst({
      where: and(eq(universeMembers.universeId, universeId), eq(universeMembers.userId, userId)),
    });
  }

  /** Les rôles de plusieurs joueurs (ceux qui ne sont pas membres sont absents). */
  async roles(universeId: string, userIds: string[]): Promise<Map<string, UniverseMember['role']>> {
    if (userIds.length === 0) return new Map();
    const rows = await this.db
      .select({ userId: universeMembers.userId, role: universeMembers.role })
      .from(universeMembers)
      .where(and(eq(universeMembers.universeId, universeId), inArray(universeMembers.userId, [...new Set(userIds)])));
    return new Map(rows.map((r) => [r.userId, r.role]));
  }

  /** Tous les membres de l'univers, staff d'abord puis par date d'arrivée. */
  async members(universeId: string): Promise<UniverseMember[]> {
    return this.db.query.universeMembers.findMany({
      where: eq(universeMembers.universeId, universeId),
      orderBy: (m, { asc }) => [asc(m.joinedAt)],
    });
  }

  async setRole(universeId: string, userId: string, role: UniverseMember['role']): Promise<void> {
    await this.db
      .update(universeMembers)
      .set({ role })
      .where(and(eq(universeMembers.universeId, universeId), eq(universeMembers.userId, userId)));
  }

  toUniverse(row: UniverseRow): Universe {
    // Le JSONB est relu à travers le schéma : les valeurs par défaut s'appliquent.
    const template = sheetTemplateSchema.safeParse(row.sheetTemplate);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      maxCharactersPerUser: row.maxCharactersPerUser,
      sheetTemplate: template.success ? template.data : { fields: [] },
    };
  }

  template(row: UniverseRow): SheetTemplate {
    return this.toUniverse(row).sheetTemplate;
  }

  view({ universe, member }: UniverseContext): UniverseView {
    return {
      universe: this.toUniverse(universe),
      myRole: member.role,
      activeCharacterId: member.activeCharacterId,
      suspendedUntil: isSuspended(member) ? member.suspendedUntil!.toISOString() : null,
    };
  }

  async update(universeId: string, patch: UpdateUniverseInput): Promise<UniverseRow> {
    const [row] = await this.db
      .update(universes)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(universes.id, universeId))
      .returning();
    return row!;
  }

  /**
   * Remplace le modèle de fiche. Les fiches existantes ne sont pas réécrites :
   * un champ retiré disparaît de l'affichage, un nouveau champ est vide.
   */
  async updateTemplate(universeId: string, template: SheetTemplate): Promise<UniverseRow> {
    const [row] = await this.db
      .update(universes)
      .set({ sheetTemplate: template, updatedAt: new Date() })
      .where(eq(universes.id, universeId))
      .returning();
    return row!;
  }

  async setSuspendedUntil(universeId: string, userId: string, until: Date | null): Promise<void> {
    await this.db
      .update(universeMembers)
      .set({ suspendedUntil: until })
      .where(and(eq(universeMembers.universeId, universeId), eq(universeMembers.userId, userId)));
  }

  async setActiveCharacter(universeId: string, userId: string, characterId: string | null): Promise<void> {
    await this.db
      .update(universeMembers)
      .set({ activeCharacterId: characterId })
      .where(and(eq(universeMembers.universeId, universeId), eq(universeMembers.userId, userId)));
  }
}

/** Le membre est-il suspendu en ce moment ? */
export function isSuspended(member: UniverseMember): boolean {
  return member.suspendedUntil !== null && member.suspendedUntil > new Date();
}

/** « L'Ère des Shinobi ! » → « l-ere-des-shinobi ». */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return slug || 'univers';
}
