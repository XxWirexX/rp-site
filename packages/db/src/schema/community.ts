import { index, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { universes } from './universes.js';
import { users } from './users.js';

/**
 * L'espace HRP d'un univers : des salons de discussion hors jeu, comme les
 * salons texte de Discord. `announcements` : seul le staff y écrit (et chaque
 * message notifie les membres) ; `discussion` : tout le monde.
 */
export const hrpChannels = pgTable(
  'hrp_channels',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    kind: text('kind').$type<'announcements' | 'discussion'>().notNull().default('discussion'),
    position: integer('position').notNull().default(0),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('hrp_channels_universe_idx').on(t.universeId, t.position)],
);

export const hrpMessages = pgTable(
  'hrp_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    channelId: uuid('channel_id')
      .notNull()
      .references(() => hrpChannels.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    /** Suppression douce, comme les posts de scène. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [index('hrp_messages_channel_idx').on(t.channelId, t.createdAt, t.id)],
);

/** Jusqu'où chaque joueur a lu chaque salon (pour les compteurs de non-lus). */
export const hrpReads = pgTable(
  'hrp_reads',
  {
    channelId: uuid('channel_id')
      .notNull()
      .references(() => hrpChannels.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.channelId, t.userId] })],
);

export type HrpChannelRow = typeof hrpChannels.$inferSelect;
export type HrpMessageRow = typeof hrpMessages.$inferSelect;
