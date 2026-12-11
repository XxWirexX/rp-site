import { z } from 'zod';
import { sceneSchema } from './scenes.js';
import { characterSchema } from './universe.js';
import { wikiSearchResultSchema } from './wiki.js';

/**
 * Recherche globale dans un univers (GET /api/search?q=…) : persos de
 * l'annuaire, scènes, posts et pages du wiki. Chaque liste ne contient que
 * ce que je peux lire.
 */
export const searchPostHitSchema = z.object({
  id: z.uuid(),
  sceneId: z.uuid(),
  locationId: z.uuid(),
  sceneTitle: z.string(),
  /** Le perso, « Narrateur », le nom du PNJ, ou « HRP ». */
  author: z.string(),
  excerpt: z.string(),
  createdAt: z.string(),
});
export type SearchPostHit = z.infer<typeof searchPostHitSchema>;

export const searchResultsSchema = z.object({
  characters: z.array(characterSchema),
  scenes: z.array(sceneSchema),
  posts: z.array(searchPostHitSchema),
  wiki: z.array(wikiSearchResultSchema),
});
export type SearchResults = z.infer<typeof searchResultsSchema>;

export const searchQuerySchema = z.object({ q: z.string().trim().min(2, 'Deux lettres au moins').max(100) });
