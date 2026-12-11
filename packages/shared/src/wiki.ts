import { z } from 'zod';
import { profileSchema } from './scenes.js';

/**
 * Contrats du wiki (/api/wiki/…). Le corps d'une page est du texte avec une
 * mise en forme légère, sans HTML :
 *   # Titre, ## Sous-titre, - liste, **gras**, *italique*, [[Autre page]]
 */

/** Une entrée du sommaire. */
export const wikiPageSummarySchema = z.object({
  id: z.uuid(),
  title: z.string(),
  category: z.string(),
  updatedAt: z.string(),
});
export type WikiPageSummary = z.infer<typeof wikiPageSummarySchema>;
export const wikiPageSummaryListSchema = z.array(wikiPageSummarySchema);

export const wikiPageSchema = wikiPageSummarySchema.extend({
  body: z.string(),
  updatedBy: profileSchema.nullable(),
  /** Les pages qui renvoient vers celle-ci avec [[Titre]]. */
  backlinks: z.array(z.object({ id: z.uuid(), title: z.string() })),
  canEdit: z.boolean(),
});
export type WikiPage = z.infer<typeof wikiPageSchema>;

/** POST /api/wiki/pages et PATCH /api/wiki/pages/:id (MJ) */
export const saveWikiPageSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Titre requis')
    .max(80)
    .refine((t) => !/[[\]]/.test(t), 'Pas de crochets dans le titre'),
  category: z.string().trim().max(40).default(''),
  body: z.string().max(50_000),
});
export type SaveWikiPageInput = z.input<typeof saveWikiPageSchema>;

export const wikiRevisionSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  editedBy: profileSchema.nullable(),
  createdAt: z.string(),
});
export type WikiRevision = z.infer<typeof wikiRevisionSchema>;
export const wikiRevisionListSchema = z.array(wikiRevisionSchema);

/** Résultat de recherche : la page et un extrait autour du terme trouvé. */
export const wikiSearchResultSchema = z.object({ id: z.uuid(), title: z.string(), category: z.string(), excerpt: z.string() });
export const wikiSearchResultListSchema = z.array(wikiSearchResultSchema);
export type WikiSearchResult = z.infer<typeof wikiSearchResultSchema>;

/** Les titres cités en [[Titre]] dans un texte (sans doublon, casse d'origine). */
export function wikiLinks(body: string): string[] {
  const seen = new Map<string, string>();
  for (const m of body.matchAll(/\[\[([^[\]\n]{1,80})\]\]/g)) {
    const t = m[1]!.trim();
    if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
  }
  return [...seen.values()];
}

/** Un extrait de `body` autour de la première occurrence de `q`. */
export function excerptAround(body: string, q: string, radius = 80): string {
  const flat = body.replace(/\s+/g, ' ');
  const i = flat.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return flat.slice(0, radius * 2) + (flat.length > radius * 2 ? '…' : '');
  const start = Math.max(0, i - radius);
  const end = Math.min(flat.length, i + q.length + radius);
  return (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '');
}

/** Le texte d'une page sans sa mise en forme (pour les extraits de recherche). */
export function wikiPlain(body: string): string {
  return body
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\[\[([^[\]\n]+)\]\]/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1');
}
