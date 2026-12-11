import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { universes } from './universes.js';
import { users } from './users.js';

/**
 * Le wiki d'un univers : des pages de contexte (lore, règles, clans, lieux…)
 * écrites par le staff et lues par tous les membres. Une page a un titre
 * unique dans l'univers (les liens [[Titre]] s'appuient dessus) et une
 * catégorie libre qui sert à ranger le sommaire.
 */
export const wikiPages = pgTable(
  'wiki_pages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** Rangement du sommaire (« Règles », « Clans »…) ; vide = « Général ». */
    category: text('category').notNull().default(''),
    body: text('body').notNull().default(''),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Unique sans tenir compte de la casse : « Clan Uchiha » et « clan uchiha » sont la même page.
    uniqueIndex('wiki_pages_title_idx').on(t.universeId, sql`lower(${t.title})`),
    index('wiki_pages_category_idx').on(t.universeId, t.category),
  ],
);

/** L'historique d'une page : chaque enregistrement garde la version précédente. */
export const wikiRevisions = pgTable(
  'wiki_revisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => wikiPages.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    editedBy: uuid('edited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('wiki_revisions_page_idx').on(t.pageId, t.createdAt)],
);

export type WikiPageRow = typeof wikiPages.$inferSelect;
