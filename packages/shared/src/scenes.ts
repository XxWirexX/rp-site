import { z } from 'zod';

/**
 * Contrats des routes /api/locations, /api/scenes et des posts de scène.
 */

const httpsUrl = z.url({ protocol: /^https$/, message: 'URL https attendue' }).max(2048);
export const profileSchema = z.object({ id: z.uuid(), username: z.string(), displayName: z.string() });

/** Ce qu'il faut pour afficher un perso dans une scène : nom, avatar, couleur. */
export const characterBriefSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  color: z.string().nullable(),
  ownerId: z.uuid(),
});
export type CharacterBrief = z.infer<typeof characterBriefSchema>;

// ── Lieux ────────────────────────────────────────────────────────────────────

export const locationSchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  name: z.string(),
  description: z.string().nullable(),
  imageUrl: z.string().nullable(),
  position: z.int(),
  /** Scènes en cours dans ce lieu (sans compter ses sous-lieux) que je peux voir. */
  ongoingScenes: z.int(),
});
export type Location = z.infer<typeof locationSchema>;
export const locationListSchema = z.array(locationSchema);

const locationFields = {
  parentId: z.uuid().nullable(),
  name: z.string().trim().min(1, 'Nom requis').max(80),
  description: z.string().trim().max(5000).nullable(),
  imageUrl: httpsUrl.nullable(),
  position: z.int().min(0).max(10_000),
};

/** POST /api/locations (MJ). */
export const createLocationSchema = z.object({
  ...locationFields,
  parentId: locationFields.parentId.default(null),
  description: locationFields.description.optional(),
  imageUrl: locationFields.imageUrl.optional(),
  position: locationFields.position.default(0),
});
export type CreateLocationInput = z.input<typeof createLocationSchema>;

/** PATCH /api/locations/:id (MJ). Changer `parentId` déplace le lieu (et ses sous-lieux). */
export const updateLocationSchema = z.object(locationFields).partial();
export type UpdateLocationInput = z.input<typeof updateLocationSchema>;

/** Range une liste plate de lieux en arbre (enfants triés par position puis nom). */
export type LocationNode = Location & { children: LocationNode[] };
export function buildLocationTree(list: Location[]): LocationNode[] {
  const nodes = new Map<string, LocationNode>(list.map((l) => [l.id, { ...l, children: [] }]));
  const roots: LocationNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  const sort = (arr: LocationNode[]) => {
    arr.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'fr'));
    arr.forEach((n) => sort(n.children));
  };
  sort(roots);
  return roots;
}

// ── Scènes ───────────────────────────────────────────────────────────────────

export const SCENE_VISIBILITIES = ['open', 'private'] as const;
export const SCENE_VISIBILITY_LABELS: Record<(typeof SCENE_VISIBILITIES)[number], string> = {
  open: 'Ouverte',
  private: 'Privée',
};
export const SCENE_STATUSES = ['ongoing', 'ended'] as const;
export const SCENE_STATUS_LABELS: Record<(typeof SCENE_STATUSES)[number], string> = {
  ongoing: 'En cours',
  ended: 'Terminée',
};

export const sceneSchema = z.object({
  id: z.uuid(),
  locationId: z.uuid(),
  title: z.string(),
  summary: z.string().nullable(),
  visibility: z.enum(SCENE_VISIBILITIES),
  status: z.enum(SCENE_STATUSES),
  createdBy: profileSchema.nullable(),
  participants: z.array(characterBriefSchema),
  /** Posts en jeu (hors coulisses et hors suppressions). */
  postCount: z.int(),
  lastPostAt: z.string().nullable(),
  createdAt: z.string(),
  /** Créateur de la scène ou staff : peut la modifier, la terminer, inviter. */
  canManage: z.boolean(),
});
export type Scene = z.infer<typeof sceneSchema>;
export const sceneListSchema = z.array(sceneSchema);

/** POST /api/scenes. Une scène privée commence avec le perso du créateur et ceux qu'il invite. */
export const createSceneSchema = z
  .object({
    locationId: z.uuid(),
    title: z.string().trim().min(1, 'Titre requis').max(120),
    summary: z.string().trim().max(2000).optional(),
    visibility: z.enum(SCENE_VISIBILITIES).default('open'),
    /** Le perso avec lequel j'ouvre la scène (obligatoire pour une scène privée). */
    characterId: z.uuid().nullable().default(null),
    /** Persos invités (scène privée). */
    inviteIds: z.array(z.uuid()).max(30).default([]),
  })
  .refine((s) => s.visibility === 'open' || s.characterId, {
    path: ['characterId'],
    message: 'Choisis le perso avec lequel tu ouvres une scène privée',
  });
export type CreateSceneInput = z.input<typeof createSceneSchema>;

/** PATCH /api/scenes/:id (créateur ou staff). `status: 'ended'` termine la scène. */
export const updateSceneSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    summary: z.string().trim().max(2000).nullable(),
    visibility: z.enum(SCENE_VISIBILITIES),
    status: z.enum(SCENE_STATUSES),
  })
  .partial();
export type UpdateSceneInput = z.input<typeof updateSceneSchema>;

/** POST /api/scenes/:id/participants : inviter un perso. */
export const addParticipantSchema = z.object({ characterId: z.uuid() });

// ── Dés ──────────────────────────────────────────────────────────────────────

/** `2d6`, `1d100+5`, `3d8-2` ; jusqu'à 50 dés de 1000 faces. */
const DICE_RE = /^(\d{1,2})?d(\d{1,4})([+-]\d{1,4})?$/i;

export type DiceFormula = { count: number; faces: number; modifier: number; text: string };

/** Lit une formule de dés. Renvoie null si elle est invalide. Le tirage lui-même se fait côté serveur. */
export function parseDice(input: string): DiceFormula | null {
  const m = DICE_RE.exec(input.replace(/\s+/g, ''));
  if (!m) return null;
  const count = m[1] ? Number(m[1]) : 1;
  const faces = Number(m[2]);
  const modifier = m[3] ? Number(m[3]) : 0;
  if (count < 1 || count > 50 || faces < 2 || faces > 1000) return null;
  const mod = modifier ? (modifier > 0 ? `+${modifier}` : `${modifier}`) : '';
  return { count, faces, modifier, text: `${count}d${faces}${mod}` };
}

export const diceRollSchema = z.object({
  formula: z.string(),
  rolls: z.array(z.int()),
  modifier: z.int(),
  total: z.int(),
});
export type DiceRoll = z.infer<typeof diceRollSchema>;

// ── Posts ────────────────────────────────────────────────────────────────────

/** ic : en jeu, en tant que perso ; ooc : coulisses (HRP) ; roll : jet de dés ; narration : narrateur ou PNJ (staff). */
export const POST_KINDS = ['ic', 'ooc', 'roll', 'narration'] as const;
export type PostKind = (typeof POST_KINDS)[number];

export const postSchema = z.object({
  id: z.uuid(),
  sceneId: z.uuid(),
  kind: z.enum(POST_KINDS),
  /** Vide si le post a été supprimé. */
  body: z.string(),
  roll: diceRollSchema.nullable(),
  author: profileSchema.nullable(),
  character: characterBriefSchema.nullable(),
  /** Narration : le PNJ qui parle, null pour le narrateur. */
  npcName: z.string().nullable(),
  /** Persos mentionnés (@Nom) dans le texte : surlignés à l'affichage. */
  mentions: z.array(characterBriefSchema),
  createdAt: z.string(),
  editedAt: z.string().nullable(),
  deleted: z.boolean(),
  /** Mon post (modifiable) ; un jet de dés ne se modifie jamais. */
  canEdit: z.boolean(),
  /** Mon post, ou je suis staff. */
  canDelete: z.boolean(),
});
export type Post = z.infer<typeof postSchema>;

/** GET /api/scenes/:id/posts : une page de posts, du plus ancien au plus récent. */
export const postPageSchema = z.object({ posts: z.array(postSchema), hasMore: z.boolean() });
export type PostPage = z.infer<typeof postPageSchema>;

const postBody = z.string().trim().min(1, 'Message vide').max(20_000);

/** POST /api/scenes/:id/posts */
export const createPostSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('ic'), characterId: z.uuid(), body: postBody }),
  z.object({ kind: z.literal('ooc'), body: postBody }),
  /** Staff seulement : le narrateur (npcName vide) ou un PNJ. */
  z.object({ kind: z.literal('narration'), npcName: z.string().trim().max(80).nullable().default(null), body: postBody }),
  z.object({
    kind: z.literal('roll'),
    formula: z.string().refine((f) => parseDice(f) !== null, 'Formule invalide (ex. 1d100, 2d6+3)'),
    /** Le perso qui lance (facultatif : un jet peut être fait en HRP). */
    characterId: z.uuid().nullable().default(null),
    /** Pour quoi on lance (« Esquive »…). */
    label: z.string().trim().max(200).default(''),
  }),
]);
export type CreatePostInput = z.input<typeof createPostSchema>;

/** PATCH /api/scenes/:id/posts/:postId */
export const updatePostSchema = z.object({ body: postBody });

export const postRevisionSchema = z.object({ body: z.string(), replacedAt: z.string() });
export const postRevisionListSchema = z.array(postRevisionSchema);
export type PostRevision = z.infer<typeof postRevisionSchema>;

// ── Mentions ─────────────────────────────────────────────────────────────────

/**
 * Les persos mentionnés dans un texte : `@Naruto` ou `@Uzumaki Naruto`
 * (le nom complet, sans tenir compte des majuscules). Les noms les plus longs
 * sont testés d'abord, pour que `@Naruto Uzumaki` ne compte pas aussi pour un
 * perso nommé `Naruto`. Le même code sert au serveur (qui notifie) et au
 * navigateur (qui surligne).
 */
export function findMentions<T extends { id: string; name: string }>(text: string, candidates: T[]): T[] {
  if (!text.includes('@')) return [];
  const lower = text.toLocaleLowerCase('fr');
  const taken: Array<[number, number]> = [];
  const found: T[] = [];
  for (const c of [...candidates].sort((a, b) => b.name.length - a.name.length)) {
    const needle = `@${c.name.toLocaleLowerCase('fr')}`;
    for (let i = lower.indexOf(needle); i !== -1; i = lower.indexOf(needle, i + 1)) {
      const end = i + needle.length;
      // Le nom doit s'arrêter là : `@Naru` ne mentionne pas Naruto.
      if (/[\p{L}\p{N}_-]/u.test(lower[end] ?? '')) continue;
      if (taken.some(([a, b]) => i < b && end > a)) continue;
      taken.push([i, end]);
      found.push(c);
      break;
    }
  }
  return found;
}
