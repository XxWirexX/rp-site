import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { scenePosts } from './scenes.js';
import { universes } from './universes.js';
import { users } from './users.js';

/**
 * Un signalement : un joueur signale un post au staff, avec une raison.
 * Le staff le traite : post supprimé (`resolved`) ou classé sans suite (`dismissed`).
 */
export const reports = pgTable(
  'reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    postId: uuid('post_id')
      .notNull()
      .references(() => scenePosts.id, { onDelete: 'cascade' }),
    reporterId: uuid('reporter_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    status: text('status').$type<'open' | 'resolved' | 'dismissed'>().notNull().default('open'),
    handledBy: uuid('handled_by').references(() => users.id, { onDelete: 'set null' }),
    /** Mot du staff en traitant le signalement. */
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    handledAt: timestamp('handled_at', { withTimezone: true }),
  },
  (t) => [index('reports_open_idx').on(t.universeId, t.createdAt).where(sql`${t.status} = 'open'`)],
);

/**
 * Une sanction contre un joueur, dans un univers : avertissement (trace et
 * notification), ou suspension (plus le droit d'écrire jusqu'à `until`).
 * L'état « suspendu » est recopié dans universe_members.suspended_until, que
 * l'UniverseGuard lit sans requête de plus.
 */
export const sanctions = pgTable(
  'sanctions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'warning' | 'suspension'>().notNull(),
    reason: text('reason').notNull(),
    /** Fin de la suspension. */
    until: timestamp('until', { withTimezone: true }),
    issuedBy: uuid('issued_by').references(() => users.id, { onDelete: 'set null' }),
    /** Le signalement qui a mené à la sanction, s'il y en a un. */
    reportId: uuid('report_id').references(() => reports.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    /** Suspension levée avant son terme. */
    liftedAt: timestamp('lifted_at', { withTimezone: true }),
  },
  (t) => [index('sanctions_user_idx').on(t.universeId, t.userId, t.createdAt)],
);

export type ReportRow = typeof reports.$inferSelect;
export type SanctionRow = typeof sanctions.$inferSelect;
