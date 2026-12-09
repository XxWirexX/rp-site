import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { universes } from './universes.js';
import { users } from './users.js';

/**
 * Un personnage. Il appartient à un joueur (`owner_id`) et à un univers.
 * Les champs communs à tous les univers sont des colonnes ; les champs propres
 * à l'univers (âge, clan, techniques…) sont dans `sheet`, un objet JSONB dont
 * la forme est donnée par universes.sheet_template.
 */
export const characters = pgTable(
  'characters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    avatarUrl: text('avatar_url'),
    /** Couleur du nom dans les scènes (#rrggbb). */
    color: text('color'),
    status: text('status').$type<'active' | 'paused' | 'dead' | 'archived'>().notNull().default('active'),
    sheet: jsonb('sheet').$type<Record<string, string | number | boolean | string[]>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('characters_owner_idx').on(t.universeId, t.ownerId),
    index('characters_universe_name_idx').on(t.universeId, t.name),
  ],
);

export type CharacterRow = typeof characters.$inferSelect;
export type NewCharacter = typeof characters.$inferInsert;
