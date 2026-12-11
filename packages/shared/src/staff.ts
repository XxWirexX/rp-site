import { z } from 'zod';
import { profileSchema } from './scenes.js';
import { universeRoleSchema, type UniverseRole } from './universe.js';

/**
 * Contrats des routes /api/staff : membres et rôles, journal du staff.
 */

export const ROLE_LABELS: Record<UniverseRole, string> = { player: 'Joueur', mj: 'MJ', admin: 'Admin' };

export const memberSchema = z.object({
  user: profileSchema,
  role: universeRoleSchema,
  joinedAt: z.string(),
  /** Persos vivants (actifs ou en pause). */
  characters: z.array(z.string()),
  /** Suspendu jusqu'à cette date (lecture seule), sinon null. */
  suspendedUntil: z.string().nullable(),
  warnings: z.int(),
});
export type Member = z.infer<typeof memberSchema>;
export const memberListSchema = z.array(memberSchema);

/** PATCH /api/staff/members/:userId (admin). */
export const updateRoleSchema = z.object({ role: universeRoleSchema });
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

export const staffActionSchema = z.object({
  id: z.uuid(),
  actor: profileSchema.nullable(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.uuid().nullable(),
  targetLabel: z.string().nullable(),
  detail: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
});
export type StaffAction = z.infer<typeof staffActionSchema>;
export const staffActionListSchema = z.array(staffActionSchema);

/** Une ligne lisible du journal : « a validé la fiche de Naruto ». */
export function staffActionText(a: StaffAction): string {
  const t = a.targetLabel ?? '?';
  const d = a.detail as Record<string, string | undefined>;
  switch (a.action) {
    case 'member.role':
      return `a passé ${t} de ${ROLE_LABELS[d.from as UniverseRole] ?? d.from} à ${ROLE_LABELS[d.to as UniverseRole] ?? d.to}`;
    case 'character.review': {
      const verbs: Record<string, string> = {
        approved: 'a validé la fiche de',
        changes_requested: 'a demandé des modifications sur la fiche de',
        rejected: 'a refusé la fiche de',
        changes_approved: 'a accepté les modifications de',
        changes_rejected: 'a refusé les modifications de',
      };
      return `${verbs[d.outcome ?? ''] ?? 'a statué sur'} ${t}`;
    }
    case 'character.status':
      return `a changé le statut de ${t} (${d.from} → ${d.to})`;
    case 'post.delete':
      return `a supprimé un post de ${t}${d.scene ? ` dans « ${d.scene} »` : ''}`;
    case 'scene.update':
      return `a modifié la scène « ${t} »${d.changes ? ` (${d.changes})` : ''}`;
    case 'scene.participant.remove':
      return `a retiré ${d.character ?? 'un perso'} de la scène « ${t} »`;
    case 'location.create':
      return `a créé le lieu ${t}`;
    case 'location.update':
      return `a modifié le lieu ${t}`;
    case 'location.delete':
      return `a supprimé le lieu ${t}`;
    case 'report.dismiss':
      return `a classé sans suite un signalement contre ${t}`;
    case 'sanction.warning':
      return `a averti ${t} : ${d.reason ?? ''}`;
    case 'sanction.suspension':
      return `a suspendu ${t} pour ${d.days} jour${Number(d.days) > 1 ? 's' : ''} : ${d.reason ?? ''}`;
    case 'sanction.lift':
      return `a levé la suspension de ${t}`;
    case 'hrp.channel.create':
      return `a créé le salon HRP ${t}`;
    case 'hrp.channel.update':
      return `a modifié le salon HRP ${t}`;
    case 'hrp.channel.delete':
      return `a supprimé le salon HRP ${t}`;
    case 'hrp.message.delete':
      return `a supprimé un message HRP de ${t}`;
    case 'wiki.page.create':
      return `a créé la page wiki ${t}`;
    case 'wiki.page.update':
      return `a modifié la page wiki ${t}`;
    case 'wiki.page.delete':
      return `a supprimé la page wiki ${t}`;
    case 'universe.update':
      return 'a modifié les réglages de l’univers';
    case 'universe.template':
      return 'a modifié le modèle de fiche';
    default:
      return `${a.action} ${t}`;
  }
}
