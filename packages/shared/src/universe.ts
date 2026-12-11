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
  /** Suspendu par le staff jusqu'à cette date : lecture seule. */
  suspendedUntil: z.string().nullable(),
});
export type UniverseView = z.infer<typeof universeViewSchema>;

/**
 * En-tête HTTP qui dit dans quel univers on agit (son slug). Le front l'ajoute
 * à chaque requête ; sans lui, l'API prend l'univers historique « default ».
 */
export const UNIVERSE_HEADER = 'x-kataru-universe';

/** GET /api/universes : un univers du catalogue, et ma place dedans si j'en suis membre. */
export const universeSummarySchema = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  memberCount: z.int(),
  /** Mon rôle si je suis membre, sinon null (je peux le rejoindre). */
  myRole: universeRoleSchema.nullable(),
});
export type UniverseSummary = z.infer<typeof universeSummarySchema>;
export const universeSummaryListSchema = z.array(universeSummarySchema);

/** POST /api/universes : créer un univers (on en devient l'admin). */
export const createUniverseSchema = z.object({
  name: z.string().trim().min(1, 'Nom requis').max(80),
  description: z.string().trim().max(2000).nullable().optional(),
});
export type CreateUniverseInput = z.infer<typeof createUniverseSchema>;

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

// ── Recrutement ──────────────────────────────────────────────────────────────

/**
 * Où en est la candidature d'un perso.
 * brouillon → soumise → validée | modifs demandées (le joueur reprend) | refusée.
 */
export const REVIEW_STATUSES = ['draft', 'submitted', 'changes_requested', 'approved', 'rejected'] as const;
export const reviewStatusSchema = z.enum(REVIEW_STATUSES);
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  draft: 'Brouillon',
  submitted: 'En attente de validation',
  changes_requested: 'Modifications demandées',
  approved: 'Validé',
  rejected: 'Refusé',
};

/** Le joueur peut encore modifier librement sa fiche (enregistrement en brouillon). */
export function isEditableDraft(status: ReviewStatus): boolean {
  return status === 'draft' || status === 'changes_requested';
}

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
  reviewStatus: reviewStatusSchema,
  /** Valeurs de la fiche. Les champs secrets n'y sont que pour le joueur du perso et le staff. */
  sheet: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])),
  /** true pour le joueur du perso et le staff : ils voient les champs secrets et peuvent modifier. */
  canEdit: z.boolean(),
  /**
   * Modifications proposées sur un perso validé, en attente du staff.
   * Seulement pour le joueur du perso et le staff, sinon null.
   */
  pendingSheet: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])).nullable(),
  submittedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Character = z.infer<typeof characterSchema>;

export const characterListSchema = z.array(characterSchema);

/** POST /api/characters/:id/submit : soumettre la candidature (avec un mot pour le staff). */
export const submitCharacterSchema = z.object({ message: z.string().trim().max(2000).optional() });
export type SubmitCharacterInput = z.infer<typeof submitCharacterSchema>;

/**
 * POST /api/characters/:id/review (MJ) : décision du staff.
 * Sur une candidature : approve, request_changes ou reject.
 * Sur des modifications d'un perso validé : approve ou reject.
 */
export const reviewDecisionSchema = z.object({
  decision: z.enum(['approve', 'request_changes', 'reject']),
  comment: z.string().trim().max(5000).optional(),
});
export type ReviewDecisionInput = z.infer<typeof reviewDecisionSchema>;

export const COMMENT_KINDS = [
  'comment',
  'submitted',
  'withdrawn',
  'approved',
  'changes_requested',
  'rejected',
  'changes_submitted',
  'changes_approved',
  'changes_rejected',
] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];

export const COMMENT_KIND_LABELS: Record<CommentKind, string> = {
  comment: 'a commenté',
  submitted: 'a soumis la fiche',
  withdrawn: 'a retiré la candidature',
  approved: 'a validé le perso',
  changes_requested: 'a demandé des modifications',
  rejected: 'a refusé le perso',
  changes_submitted: 'a proposé des modifications de fiche',
  changes_approved: 'a validé les modifications',
  changes_rejected: 'a refusé les modifications',
};

export const createCommentSchema = z.object({ body: z.string().trim().min(1, 'Message vide').max(5000) });
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export const characterCommentSchema = z.object({
  id: z.uuid(),
  kind: z.enum(COMMENT_KINDS),
  body: z.string().nullable(),
  author: z.object({ id: z.uuid(), username: z.string(), displayName: z.string() }).nullable(),
  /** L'auteur fait-il partie du staff (pour l'afficher) ? */
  byStaff: z.boolean(),
  createdAt: z.string(),
});
export type CharacterComment = z.infer<typeof characterCommentSchema>;
export const characterCommentListSchema = z.array(characterCommentSchema);
