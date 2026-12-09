import { z } from 'zod';
import { sheetTemplateSchema } from './sheet.js';

/**
 * Contrats des routes /api/universe et /api/characters.
 */

/**
 * Rôles d'un joueur dans un univers. Le MVP n'utilise que ces trois-là ;
 * modérateur et valideur viendront avec le module staff.
 * L'ordre compte : un rôle a tous les droits des rôles avant lui.
 */
export const UNIVERSE_ROLES = ['player', 'mj', 'admin'] as const;
export const universeRoleSchema = z.enum(UNIVERSE_ROLES);
export type UniverseRole = z.infer<typeof universeRoleSchema>;

export function hasRole(role: UniverseRole, atLeast: UniverseRole): boolean {
  return UNIVERSE_ROLES.indexOf(role) >= UNIVERSE_ROLES.indexOf(atLeast);
}

export const universeSchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** Nombre de persos vivants (actifs ou en pause) qu'un joueur peut avoir. */
  maxCharactersPerUser: z.int(),
  sheetTemplate: sheetTemplateSchema,
});
export type Universe = z.infer<typeof universeSchema>;

/** GET /api/universe : l'univers, et ma place dedans. */
export const universeViewSchema = z.object({
  universe: universeSchema,
  myRole: universeRoleSchema,
  /** Le perso sous lequel j'écris en ce moment (sélecteur), ou null. */
  activeCharacterId: z.uuid().nullable(),
});
export type UniverseView = z.infer<typeof universeViewSchema>;

/** PATCH /api/universe (admin). */
export const updateUniverseSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(2000).nullable(),
    maxCharactersPerUser: z.int().min(1).max(50),
  })
  .partial();
export type UpdateUniverseInput = z.infer<typeof updateUniverseSchema>;

// ── Personnages ──────────────────────────────────────────────────────────────

/** actif : joué ; en pause : mis de côté ; mort ; archivé : retiré (ne compte plus dans le quota). */
export const CHARACTER_STATUSES = ['active', 'paused', 'dead', 'archived'] as const;
export const characterStatusSchema = z.enum(CHARACTER_STATUSES);
export type CharacterStatus = z.infer<typeof characterStatusSchema>;

export const CHARACTER_STATUS_LABELS: Record<CharacterStatus, string> = {
  active: 'Actif',
  paused: 'En pause',
  dead: 'Mort',
  archived: 'Archivé',
};

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Couleur au format #rrggbb');

/**
 * Les champs fixes du perso. Les champs propres à l'univers vont dans `sheet`,
 * validé côté API par le modèle de fiche (buildSheetSchema).
 */
const characterFields = {
  name: z.string().trim().min(1, 'Nom requis').max(80),
  avatarUrl: z.url({ protocol: /^https$/, message: 'URL https attendue' }).max(2048).nullable(),
  color: colorSchema.nullable(),
  /** Valeurs de la fiche, validées côté API par le modèle de l'univers (buildSheetSchema). */
  sheet: z.record(z.string(), z.unknown()),
};

/**
 * Les champs fixes du perso sont validés ici ; les champs propres à l'univers
 * vont dans `sheet`, validé côté API par le modèle de fiche.
 */
export const createCharacterSchema = z.object({
  ...characterFields,
  avatarUrl: characterFields.avatarUrl.optional(),
  color: characterFields.color.optional(),
  sheet: characterFields.sheet.default({}),
});
export type CreateCharacterInput = z.input<typeof createCharacterSchema>;

/** PATCH : on n'envoie que ce qui change. Si `sheet` est envoyé, il remplace toute la fiche. */
export const updateCharacterSchema = z.object({ ...characterFields, status: characterStatusSchema }).partial();
export type UpdateCharacterInput = z.input<typeof updateCharacterSchema>;

export const characterSchema = z.object({
  id: z.uuid(),
  universeId: z.uuid(),
  owner: z.object({ id: z.uuid(), username: z.string(), displayName: z.string() }),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  color: z.string().nullable(),
  status: characterStatusSchema,
  /** Valeurs de la fiche. Les champs secrets n'y sont que pour le joueur du perso et le staff. */
  sheet: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])),
  /** true pour le joueur du perso et le staff : ils voient les champs secrets et peuvent modifier. */
  canEdit: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Character = z.infer<typeof characterSchema>;

export const characterListSchema = z.array(characterSchema);
