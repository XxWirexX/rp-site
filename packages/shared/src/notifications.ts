import { z } from 'zod';
import { profileSchema } from './scenes.js';

/**
 * Contrats des notifications in-app (GET /api/notifications…).
 * Elles arrivent aussi en direct par Socket.IO (`notification:new`).
 */

export const NOTIFICATION_KINDS = ['mention', 'reply', 'invite', 'review', 'warning', 'suspension', 'report', 'announcement'] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const notificationSchema = z.object({
  id: z.uuid(),
  kind: z.enum(NOTIFICATION_KINDS),
  actor: profileSchema.nullable(),
  /** La scène concernée (mention, réponse, invitation). */
  scene: z.object({ id: z.uuid(), title: z.string(), locationId: z.uuid() }).nullable(),
  postId: z.uuid().nullable(),
  /** Mon perso concerné. */
  character: z.object({ id: z.uuid(), name: z.string() }).nullable(),
  /** Pour `review` : la décision (approved, changes_requested…) ; sinon un extrait. */
  detail: z.string().nullable(),
  /** Posts regroupés dans une notification `reply`. */
  count: z.int(),
  createdAt: z.string(),
  read: z.boolean(),
});
export type Notification = z.infer<typeof notificationSchema>;

export const notificationPageSchema = z.object({
  notifications: z.array(notificationSchema),
  unread: z.int(),
});
export type NotificationPage = z.infer<typeof notificationPageSchema>;

/** POST /api/notifications/read : des notifications précises, ou toutes. */
export const markReadSchema = z.union([
  z.object({ ids: z.array(z.uuid()).min(1).max(200) }),
  z.object({ all: z.literal(true) }),
  /** Tout ce qui concerne une scène (on vient de l'ouvrir). */
  z.object({ sceneId: z.uuid() }),
]);
export type MarkReadInput = z.infer<typeof markReadSchema>;

/** Le texte d'une notification, pour la liste et le titre de l'onglet. */
export function notificationText(n: Notification): string {
  const who = n.actor?.displayName ?? 'Quelqu’un';
  const scene = n.scene ? `« ${n.scene.title} »` : 'une scène';
  switch (n.kind) {
    case 'mention':
      return `${who} a mentionné ${n.character?.name ?? 'ton perso'} dans ${scene}`;
    case 'reply':
      return n.count > 1 ? `${n.count} nouveaux posts dans ${scene}` : `${who} a écrit dans ${scene}`;
    case 'invite':
      return `${n.character?.name ?? 'Ton perso'} est invité dans ${scene}`;
    case 'warning':
      return `Avertissement du staff : ${n.detail ?? ''}`;
    case 'suspension':
      return `Tu es suspendu (lecture seule) : ${n.detail ?? ''}`;
    case 'announcement':
      return `Annonce de ${who} : ${n.detail ?? ''}`;
    case 'report':
      return `${who} a signalé un post dans ${scene}`;
    case 'review': {
      const name = n.character?.name ?? 'ta fiche';
      const verdicts: Record<string, string> = {
        approved: `La fiche de ${name} est validée : tu peux jouer !`,
        changes_requested: `Le staff demande des modifications sur la fiche de ${name}`,
        rejected: `La fiche de ${name} a été refusée`,
        changes_approved: `Les modifications de ${name} sont acceptées`,
        changes_rejected: `Les modifications de ${name} sont refusées`,
        comment: `Nouveau commentaire du staff sur la fiche de ${name}`,
      };
      return verdicts[n.detail ?? ''] ?? `Du nouveau sur la fiche de ${name}`;
    }
  }
}
