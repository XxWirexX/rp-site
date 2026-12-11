import { sql } from 'drizzle-orm';
import { index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
import { characters } from './characters.js';
import { universes } from './universes.js';
import { users } from './users.js';

/**
 * Un lieu de l'univers. Les lieux forment un arbre (pays > village > lieu) :
 * `parent_id` pointe vers le lieu qui le contient, null pour une racine.
 * Le staff les crée ; les scènes vivent dedans (ils remplacent les salons Discord).
 */
export const locations = pgTable(
  'locations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    /**
     * Auto-référence : `AnyPgColumn` évite à TypeScript de tourner en rond.
     * `restrict` : on ne supprime pas un lieu qui contient encore des lieux.
     */
    parentId: uuid('parent_id').references((): AnyPgColumn => locations.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    description: text('description'),
    imageUrl: text('image_url'),
    /** Ordre d'affichage parmi les lieux frères (plus petit en premier). */
    position: integer('position').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('locations_parent_idx').on(t.universeId, t.parentId, t.position)],
);

/**
 * Une scène : un fil de posts dans un lieu. Ouverte (tout le monde peut lire
 * et rejoindre) ou privée (seuls les participants et le staff la voient).
 */
export const scenes = pgTable(
  'scenes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    universeId: uuid('universe_id')
      .notNull()
      .references(() => universes.id, { onDelete: 'cascade' }),
    /** `restrict` : un lieu qui a des scènes ne se supprime pas (on perdrait du RP). */
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    summary: text('summary'),
    visibility: text('visibility').$type<'open' | 'private'>().notNull().default('open'),
    status: text('status').$type<'ongoing' | 'ended'>().notNull().default('ongoing'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    /** Date du dernier post : ordonne les scènes d'un lieu (les plus vivantes d'abord). */
    lastPostAt: timestamp('last_post_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('scenes_location_idx').on(t.locationId, t.status),
    index('scenes_universe_activity_idx').on(t.universeId, sql`${t.lastPostAt} desc nulls last`),
  ],
);

/**
 * Les persos qui participent à une scène. Un perso y entre en postant (scène
 * ouverte) ou en y étant invité (scène privée). Le joueur est recopié pour
 * vérifier vite « ce joueur a-t-il accès à cette scène ? ».
 */
export const sceneParticipants = pgTable(
  'scene_participants',
  {
    sceneId: uuid('scene_id')
      .notNull()
      .references(() => scenes.id, { onDelete: 'cascade' }),
    characterId: uuid('character_id')
      .notNull()
      .references(() => characters.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.sceneId, t.characterId] }), index('scene_participants_user_idx').on(t.userId, t.sceneId)],
);

/** Résultat d'un jet de dés, calculé par le serveur (le joueur ne fournit que la formule). */
export type DiceRollJson = { formula: string; rolls: number[]; modifier: number; total: number };

/**
 * Un post de scène.
 * - `ic` : en jeu, écrit *en tant que* un perso (`character_id`) ;
 * - `ooc` : hors jeu (HRP), dans les coulisses de la scène, au nom du joueur ;
 * - `roll` : un jet de dés, tiré par le serveur, jamais modifiable ;
 * - `narration` : le staff écrit en narrateur, ou au nom d'un PNJ (`npc_name`).
 */
export const scenePosts = pgTable(
  'scene_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sceneId: uuid('scene_id')
      .notNull()
      .references(() => scenes.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    /** `set null` : si un perso disparaît, le post reste (affiché « perso supprimé »). */
    characterId: uuid('character_id').references(() => characters.id, { onDelete: 'set null' }),
    kind: text('kind').$type<'ic' | 'ooc' | 'roll' | 'narration'>().notNull(),
    /** Narration : nom du PNJ qui parle, null pour le narrateur. */
    npcName: text('npc_name'),
    body: text('body').notNull().default(''),
    roll: jsonb('roll').$type<DiceRollJson>(),
    /** Persos mentionnés (@Nom) dans le texte, reconnus par le serveur à l'écriture. */
    mentions: uuid('mentions')
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    /** Suppression douce : le post reste en base (modération), son texte n'est plus servi. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [index('scene_posts_scene_idx').on(t.sceneId, t.createdAt, t.id)],
);

/** Les versions précédentes d'un post modifié (« édition avec historique »). */
export const scenePostRevisions = pgTable(
  'scene_post_revisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    postId: uuid('post_id')
      .notNull()
      .references(() => scenePosts.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    /** Quand ce texte a été remplacé. */
    replacedAt: timestamp('replaced_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('scene_post_revisions_post_idx').on(t.postId, t.replacedAt)],
);

export type LocationRow = typeof locations.$inferSelect;
export type SceneRow = typeof scenes.$inferSelect;
export type ScenePostRow = typeof scenePosts.$inferSelect;
