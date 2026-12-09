import { jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/**
 * Un univers de RP. Le MVP n'en utilise qu'un, mais chaque table future
 * (personnages, lieux, scènes…) portera un `universe_id` pour que le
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
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
