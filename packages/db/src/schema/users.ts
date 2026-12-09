import { sql } from 'drizzle-orm';
import { index, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/**
 * Un compte joueur. Le compte est global (il n'appartient pas à un univers) :
 * c'est la *personne*. Ses persos, eux, appartiendront à un univers.
 *
 * `email` et `passwordHash` sont facultatifs : quelqu'un qui s'inscrit
 * uniquement via Discord n'a ni l'un ni l'autre.
 */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Toujours stocké en minuscules, pour que « Wire@x.fr » et « wire@x.fr » soient le même compte. */
    email: text('email').unique(),
    /** Hash argon2id du mot de passe. Jamais le mot de passe lui-même. */
    passwordHash: text('password_hash'),
    /**
     * Identifiant du joueur (lettres, chiffres, _ et -), utilisé dans les URLs et les mentions.
     * Unique sans tenir compte de la casse : « Wire » et « wire » ne peuvent pas coexister.
     */
    username: text('username').notNull(),
    /** Nom affiché, libre. */
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    /** Fuseau IANA, ex. « Europe/Paris ». Sert à afficher les heures et, plus tard, les dispos. */
    timezone: text('timezone').notNull().default('Europe/Paris'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_username_lower_idx').on(sql`lower(${t.username})`)],
);

/**
 * Comptes externes liés à un joueur (Discord pour le MVP, d'autres plus tard).
 * Un joueur peut en avoir plusieurs, un compte Discord ne peut appartenir qu'à un joueur.
 */
export const oauthAccounts = pgTable(
  'oauth_accounts',
  {
    provider: text('provider').$type<'discord'>().notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerAccountId] }), index('oauth_accounts_user_idx').on(t.userId)],
);

/**
 * Sessions de connexion. Le navigateur garde un jeton aléatoire dans un cookie
 * httpOnly ; ici on ne stocke que son empreinte SHA-256. Si la base fuit,
 * les jetons ne sont pas réutilisables. Se déconnecter = supprimer la ligne.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
