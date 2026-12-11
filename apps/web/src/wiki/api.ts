import {
  wikiPageSchema,
  wikiPageSummaryListSchema,
  wikiRevisionListSchema,
  wikiSearchResultListSchema,
  type SaveWikiPageInput,
} from '@kataru/shared';
import { request } from '../auth/api';

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const fetchWikiPages = async () => wikiPageSummaryListSchema.parse(await request('/wiki/pages'));
export const fetchWikiPage = async (id: string) => wikiPageSchema.parse(await request(`/wiki/pages/${id}`));
export const searchWiki = async (q: string) => wikiSearchResultListSchema.parse(await request(`/wiki/pages/search?q=${encodeURIComponent(q)}`));
export const fetchWikiRevisions = async (id: string) => wikiRevisionListSchema.parse(await request(`/wiki/pages/${id}/revisions`));
export const createWikiPage = async (input: SaveWikiPageInput) => wikiPageSchema.parse(await request('/wiki/pages', json('POST', input)));
export const updateWikiPage = async (id: string, input: SaveWikiPageInput) => wikiPageSchema.parse(await request(`/wiki/pages/${id}`, json('PATCH', input)));
export const deleteWikiPage = (id: string) => request(`/wiki/pages/${id}`, { method: 'DELETE' });
