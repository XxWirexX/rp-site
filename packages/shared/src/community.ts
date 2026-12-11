import { z } from 'zod';
import { profileSchema } from './scenes.js';
import { universeRoleSchema } from './universe.js';

/**
 * Contrats de l'espace HRP (/api/hrp/…) : salons et messages hors jeu.
 */

export const HRP_CHANNEL_KINDS = ['announcements', 'discussion'] as const;
export const HRP_CHANNEL_KIND_LABELS: Record<(typeof HRP_CHANNEL_KINDS)[number], string> = {
  announcements: 'Annonces (seul le staff écrit)',
  discussion: 'Discussion',
};

export const hrpChannelSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  kind: z.enum(HRP_CHANNEL_KINDS),
  position: z.int(),
  lastMessageAt: z.string().nullable(),
  /** Messages des autres arrivés depuis ma dernière visite. */
  unread: z.int(),
  canWrite: z.boolean(),
});
export type HrpChannel = z.infer<typeof hrpChannelSchema>;
export const hrpChannelListSchema = z.array(hrpChannelSchema);

const channelFields = {
  name: z.string().trim().min(1, 'Nom requis').max(40),
  description: z.string().trim().max(300).nullable(),
  kind: z.enum(HRP_CHANNEL_KINDS),
  position: z.int().min(0).max(1000),
};
/** POST /api/hrp/channels (MJ) */
export const createHrpChannelSchema = z.object({
  ...channelFields,
  description: channelFields.description.optional(),
  kind: channelFields.kind.default('discussion'),
  position: channelFields.position.default(100),
});
export type CreateHrpChannelInput = z.input<typeof createHrpChannelSchema>;
/** PATCH /api/hrp/channels/:id (MJ) */
export const updateHrpChannelSchema = z.object(channelFields).partial();
export type UpdateHrpChannelInput = z.input<typeof updateHrpChannelSchema>;

export const hrpMessageSchema = z.object({
  id: z.uuid(),
  channelId: z.uuid(),
  body: z.string(),
  author: profileSchema.nullable(),
  /** Rôle de l'auteur dans l'univers (badge MJ / admin). */
  authorRole: universeRoleSchema.nullable(),
  createdAt: z.string(),
  editedAt: z.string().nullable(),
  deleted: z.boolean(),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
});
export type HrpMessage = z.infer<typeof hrpMessageSchema>;
export const hrpMessagePageSchema = z.object({ messages: z.array(hrpMessageSchema), hasMore: z.boolean() });
export type HrpMessagePage = z.infer<typeof hrpMessagePageSchema>;

/** POST /api/hrp/channels/:id/messages et PATCH …/messages/:messageId */
export const hrpMessageBodySchema = z.object({ body: z.string().trim().min(1, 'Message vide').max(4000) });

/** Les droits sur un message reçu en direct, recalculés pour celui qui le reçoit. */
export function hrpForViewer(m: HrpMessage, meId: string, isStaff: boolean): HrpMessage {
  const mine = m.author?.id === meId;
  return { ...m, canEdit: mine && !m.deleted, canDelete: (mine || isStaff) && !m.deleted };
}

// ── Messages privés (/api/dm/…) ─────────────────────────────────────────────

export const dmConversationSchema = z.object({
  id: z.uuid(),
  /** Nom du groupe, null pour une conversation à deux. */
  title: z.string().nullable(),
  /** Les autres participants (moi exclu), présents dans la conversation. */
  others: z.array(profileSchema),
  lastMessageAt: z.string(),
  /** Extrait du dernier message, pour la liste. */
  lastMessage: z.object({ authorId: z.uuid().nullable(), body: z.string() }).nullable(),
  unread: z.int(),
});
export type DmConversation = z.infer<typeof dmConversationSchema>;
export const dmConversationListSchema = z.array(dmConversationSchema);

export const dmMessageSchema = z.object({
  id: z.uuid(),
  conversationId: z.uuid(),
  body: z.string(),
  author: profileSchema.nullable(),
  createdAt: z.string(),
  editedAt: z.string().nullable(),
  deleted: z.boolean(),
  /** Seul l'auteur modifie ou supprime ses messages privés. */
  mine: z.boolean(),
});
export type DmMessage = z.infer<typeof dmMessageSchema>;
export const dmMessagePageSchema = z.object({ messages: z.array(dmMessageSchema), hasMore: z.boolean() });
export type DmMessagePage = z.infer<typeof dmMessagePageSchema>;

/** POST /api/dm/conversations : écrire à un ou plusieurs membres de l'univers. */
export const startDmSchema = z.object({
  userIds: z.array(z.uuid()).min(1, 'Choisis au moins un destinataire').max(9, 'Neuf destinataires au plus'),
  /** Nom du groupe (à plusieurs seulement). */
  title: z.string().trim().max(60).optional(),
  body: hrpMessageBodySchema.shape.body,
});
export type StartDmInput = z.infer<typeof startDmSchema>;

/** Les membres de l'univers à qui écrire (GET /api/dm/contacts). */
export const dmContactListSchema = z.array(profileSchema);

/** Le message reçu en direct est « neutre » : `mine` recalculé par celui qui le reçoit. */
export function dmForViewer(m: DmMessage, meId: string): DmMessage {
  return { ...m, mine: m.author?.id === meId };
}

/** Le nom à afficher pour une conversation. */
export function dmTitle(c: Pick<DmConversation, 'title' | 'others'>): string {
  if (c.title) return c.title;
  if (c.others.length === 0) return 'Conversation vide';
  return c.others.map((o) => o.displayName).join(', ');
}
