import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { universeMembers, universes, type Database, type UniverseMember, type UniverseRow } from '@kataru/db';
import {
  sheetTemplateSchema,
  type SheetTemplate,
  type Universe,
  type UniverseView,
  type UpdateUniverseInput,
} from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from './universe-context.js';

/** Slug de l'univers unique du MVP (créé par la migration 0002). */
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

  /**
   * Inscrit le joueur dans l'univers à sa première visite et renvoie sa place.
   * Tant que l'univers n'a pas d'admin, le plus ancien compte de Kataru le devient :
   * c'est ainsi que le créateur du site récupère les droits sans configuration.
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
    return { universe: this.toUniverse(universe), myRole: member.role, activeCharacterId: member.activeCharacterId };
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

  async setActiveCharacter(universeId: string, userId: string, characterId: string | null): Promise<void> {
    await this.db
      .update(universeMembers)
      .set({ activeCharacterId: characterId })
      .where(and(eq(universeMembers.universeId, universeId), eq(universeMembers.userId, userId)));
  }
}
