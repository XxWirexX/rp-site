import { sql } from 'drizzle-orm';
import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';
import { scenePosts, scenes } from './scenes.js';
import { universes } from './universes.js';
import { users } from './users.js';

/**
 * Une notification in-app pour un joueur.
 * - `mention` : un de mes persos a été mentionné (@Nom) dans un post ;
 * - `reply` : quelqu'un a écrit dans une scène où je joue ;
 * - `invite` : un de mes persos a été invité dans une scène ;
 * - `review` : le staff a statué sur une de mes fiches ;
 * - `warning` / `suspension` : une sanction du staff (raison dans `detail`) ;
 * - `report` : (staff) un post vient d'être signalé.
 *
 * Les réponses d'une même scène sont regroupées : tant que la notification
 * n'est pas lue, un nouveau post l'incrémente (`count`) au lieu d'en créer une autre.
 */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    /** Le destinataire. */
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<'mention' | 'reply' | 'invite' | 'review' | 'warning' | 'suspension' | 'report' | 'announcement'>().notNull(),
    /** Qui a déclenché la notification (null si son compte a été supprimé). */
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    sceneId: uuid('scene_id').references(() => scenes.id, { onDelete: 'cascade' }),
    postId: uuid('post_id').references(() => scenePosts.id, { onDelete: 'cascade' }),
    /** Mon perso concerné (mentionné, invité, fiche validée…). */
    characterId: uuid('character_id').references(() => characters.id, { onDelete: 'cascade' }),
    /** Texte court figé au moment de la notification (décision du staff, extrait du post…). */
    detail: text('detail'),
    /** Nombre d'événements regroupés (posts dans la scène depuis la dernière lecture). */
    count: integer('count').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (t) => [
    index('notifications_user_idx').on(t.userId, sql`${t.createdAt} desc`),
    // Les non lues : compteur de la cloche et regroupement des réponses.
    index('notifications_unread_idx').on(t.userId, t.sceneId).where(sql`${t.readAt} is null`),
  ],
);

export type NotificationRow = typeof notifications.$inferSelect;
