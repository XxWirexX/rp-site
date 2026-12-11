import { sql } from 'drizzle-orm';
import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { universes } from './universes.js';
import { users } from './users.js';

/**
 * Le journal du staff : qui a fait quoi, quand (changer un rôle, valider une
 * fiche, supprimer le post d'un autre, créer un lieu…). On n'y efface rien.
 *
 * `target_label` fige un nom lisible (« Konoha », « Naruto ») : l'entrée reste
 * compréhensible même si la cible est renommée ou supprimée.
 */
export const staffActions = pgTable(
  'staff_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    /** Ex. `member.role`, `character.review`, `post.delete`, `location.create`. */
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id'),
    targetLabel: text('target_label'),
    /** Détails propres à l'action (ancien et nouveau rôle, décision, commentaire…). */
    detail: jsonb('detail').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('staff_actions_universe_idx').on(t.universeId, sql`${t.createdAt} desc`)],
);

export type StaffActionRow = typeof staffActions.$inferSelect;
