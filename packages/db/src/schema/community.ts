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

/**
 * Messages privés : une conversation entre deux joueurs ou plus, dans un
 * univers. Une conversation à deux sans titre est unique par paire (on la
 * rouvre au lieu d'en créer une nouvelle) ; à plusieurs, c'est un groupe.
 */
export const dmConversations = pgTable(
  'dm_conversations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    /** Nom d'un groupe ; null pour une conversation à deux. */
    title: text('title'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastMessageAt: timestamp('last_message_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('dm_conversations_universe_idx').on(t.universeId, t.lastMessageAt)],
);

/** Qui est dans la conversation, et jusqu'où chacun a lu. `left_at` : a quitté le groupe. */
export const dmParticipants = pgTable(
  'dm_participants',
  {
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => dmConversations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    lastReadAt: timestamp('last_read_at', { withTimezone: true }).notNull().defaultNow(),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp('left_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.conversationId, t.userId] }), index('dm_participants_user_idx').on(t.userId)],
);

export const dmMessages = pgTable(
  'dm_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversationId: uuid('conversation_id')
      .notNull()
      .references(() => dmConversations.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [index('dm_messages_conversation_idx').on(t.conversationId, t.createdAt, t.id)],
);

export type DmConversationRow = typeof dmConversations.$inferSelect;
export type DmMessageRow = typeof dmMessages.$inferSelect;
