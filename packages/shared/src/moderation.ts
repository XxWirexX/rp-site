import { z } from 'zod';
import { profileSchema } from './scenes.js';

/**
 * Modération : signalements de posts et sanctions (routes /api/staff/reports,
 * /api/staff/sanctions, et POST /api/scenes/:id/posts/:postId/report).
 */

/** POST /api/scenes/:sceneId/posts/:postId/report */
export const reportPostSchema = z.object({
  reason: z.string().trim().min(3, 'Explique en quelques mots ce qui pose problème').max(500),
});
export type ReportPostInput = z.infer<typeof reportPostSchema>;

export const REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;

export const reportSchema = z.object({
  id: z.uuid(),
  reason: z.string(),
  status: z.enum(REPORT_STATUSES),
  reporter: profileSchema.nullable(),
  createdAt: z.string(),
  handledBy: profileSchema.nullable(),
  note: z.string().nullable(),
  post: z.object({
    id: z.uuid(),
    sceneId: z.uuid(),
    sceneTitle: z.string(),
    locationId: z.uuid(),
    kind: z.string(),
    body: z.string(),
    author: profileSchema.nullable(),
    /** Le perso ou le PNJ au nom duquel le post a été écrit. */
    speaker: z.string().nullable(),
    deleted: z.boolean(),
  }),
});
export type Report = z.infer<typeof reportSchema>;
export const reportListSchema = z.array(reportSchema);

/** POST /api/staff/reports/:id : supprimer le post signalé, ou classer sans suite. */
export const handleReportSchema = z.object({
  action: z.enum(['delete_post', 'dismiss']),
  note: z.string().trim().max(500).optional(),
});
export type HandleReportInput = z.infer<typeof handleReportSchema>;

export const SANCTION_KINDS = ['warning', 'suspension'] as const;
export const SANCTION_LABELS: Record<(typeof SANCTION_KINDS)[number], string> = {
  warning: 'Avertissement',
  suspension: 'Suspension',
};

/** POST /api/staff/sanctions */
export const createSanctionSchema = z
  .object({
    userId: z.uuid(),
    kind: z.enum(SANCTION_KINDS),
    reason: z.string().trim().min(3, 'Raison requise').max(1000),
    /** Durée d'une suspension, en jours. */
    days: z.int().min(1).max(365).optional(),
    reportId: z.uuid().optional(),
  })
  .refine((s) => s.kind !== 'suspension' || s.days, { path: ['days'], message: 'Durée de la suspension requise' });
export type CreateSanctionInput = z.input<typeof createSanctionSchema>;

export const sanctionSchema = z.object({
  id: z.uuid(),
  kind: z.enum(SANCTION_KINDS),
  reason: z.string(),
  until: z.string().nullable(),
  issuedBy: profileSchema.nullable(),
  createdAt: z.string(),
  liftedAt: z.string().nullable(),
  /** Suspension en cours. */
  active: z.boolean(),
});
export type Sanction = z.infer<typeof sanctionSchema>;
export const sanctionListSchema = z.array(sanctionSchema);

/** « 14 déc., 18:00 » */
export function formatUntil(iso: string): string {
  return new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
