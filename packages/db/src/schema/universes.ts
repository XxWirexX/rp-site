import { integer, jsonb, pgTable, primaryKey, text, timestamp, uuid, index } from 'drizzle-orm/pg-core';
import { users } from './users.js';

/** Copie du type de @kataru/shared (le paquet db ne dépend pas de shared). */
type SheetTemplateJson = { fields: Array<Record<string, unknown> & { key: string; type: string }> };

/**
 * Un univers de RP. Le MVP n'en utilise qu'un (slug « default », créé par la
 * migration 0002), mais chaque table métier porte un `universe_id` pour que le
 * multi-univers soit une ouverture et non une réécriture.
 */
export const universes = pgTable('universes', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  /** Modules activés (economy, combat, factions…) et vocabulaire personnalisé. */
  settings: jsonb('settings').$type<{ modules: string[]; vocabulary: Record<string, string> }>()
    .notNull()
    .default({ modules: [], vocabulary: {} }),
  /**
   * Modèle de fiche défini par le MJ : la liste des champs (type, visibilité,
   * contraintes). Validé par sheetTemplateSchema de @kataru/shared.
   */
  sheetTemplate: jsonb('sheet_template').$type<SheetTemplateJson>().notNull().default({ fields: [] }),
  /** Quota de persos vivants (actifs ou en pause) par joueur. */
  maxCharactersPerUser: integer('max_characters_per_user').notNull().default(3),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * La place d'un joueur dans un univers : son rôle, et le perso sous lequel il
 * écrit en ce moment (le sélecteur de perso). Créée à sa première visite.
 */
export const universeMembers = pgTable(
  'universe_members',
  {
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<'player' | 'mj' | 'admin'>().notNull().default('player'),
    /** Pas de clé étrangère ici (characters référence déjà universes) : vérifié par le service. */
    activeCharacterId: uuid('active_character_id'),
    /** Suspendu jusqu'à cette date (voir la table sanctions) : lecture seule dans l'univers. */
    suspendedUntil: timestamp('suspended_until', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.universeId, t.userId] }), index('universe_members_user_idx').on(t.userId)],
);

export type UniverseRow = typeof universes.$inferSelect;
export type UniverseMember = typeof universeMembers.$inferSelect;
