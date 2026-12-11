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
