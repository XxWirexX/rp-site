import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

type SheetJson = Record<string, string | number | boolean | string[]>;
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
    sheet: jsonb('sheet').$type<SheetJson>().notNull().default({}),
    /**
     * Où en est la candidature : brouillon → soumise → validée, refusée ou
     * modifs demandées (qui repasse en brouillon côté joueur).
     */
    reviewStatus: text('review_status')
      .$type<'draft' | 'submitted' | 'changes_requested' | 'approved' | 'rejected'>()
      .notNull()
      .default('draft'),
    /**
     * Modifications de fiche proposées par le joueur sur un perso déjà validé.
     * La fiche en vigueur (`sheet`) ne change qu'une fois le staff d'accord.
     */
    pendingSheet: jsonb('pending_sheet').$type<SheetJson>(),
    /** Dernière soumission (candidature ou modifications) : ordonne la file du staff. */
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('characters_owner_idx').on(t.universeId, t.ownerId),
    index('characters_universe_name_idx').on(t.universeId, t.name),
    index('characters_review_idx').on(t.universeId, t.reviewStatus),
  ],
);

/**
 * Le fil d'une candidature : commentaires du staff et du joueur, et
 * événements (soumise, validée, modifs demandées…). Visible du joueur du
 * perso et du staff uniquement.
 */
export const characterComments = pgTable(
  'character_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    /** Null si le compte de l'auteur a été supprimé. */
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    kind: text('kind')
      .$type<
        | 'comment'
        | 'submitted'
        | 'withdrawn'
        | 'approved'
        | 'changes_requested'
        | 'rejected'
        | 'changes_submitted'
        | 'changes_approved'
        | 'changes_rejected'
      >()
      .notNull()
      .default('comment'),
    body: text('body'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('character_comments_character_idx').on(t.characterId, t.createdAt)],
);

export type CharacterRow = typeof characters.$inferSelect;
export type NewCharacter = typeof characters.$inferInsert;
export type CharacterCommentRow = typeof characterComments.$inferSelect;
