import {
  characterCommentListSchema,
  characterListSchema,
  characterSchema,
  universeSummaryListSchema,
  universeViewSchema,
  type CreateUniverseInput,
  type CreateCharacterInput,
  type ReviewDecisionInput,
  type SheetTemplate,
  type UpdateCharacterInput,
  type UpdateUniverseInput,
} from '@kataru/shared';
import { request } from '../auth/api';

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

// ── Catalogue des univers ────────────────────────────────────────────────────

export const fetchUniverses = async () => universeSummaryListSchema.parse(await request('/universes'));

export const createUniverse = async (input: CreateUniverseInput) =>
  universeViewSchema.parse(await request('/universes', json('POST', input)));

export const joinUniverse = async (slug: string) =>
  universeViewSchema.parse(await request(`/universes/${encodeURIComponent(slug)}/join`, { method: 'POST' }));

// ── Univers courant ──────────────────────────────────────────────────────────

export const fetchUniverse = async () => universeViewSchema.parse(await request('/universe'));

export const updateUniverse = async (input: UpdateUniverseInput) =>
  universeViewSchema.parse(await request('/universe', json('PATCH', input)));

export const updateTemplate = async (template: SheetTemplate) =>
  universeViewSchema.parse(await request('/universe/sheet-template', json('PUT', template)));

export const fetchCharacters = async () => characterListSchema.parse(await request('/characters'));
export const fetchMyCharacters = async () => characterListSchema.parse(await request('/characters/mine'));
export const fetchCharacter = async (id: string) => characterSchema.parse(await request(`/characters/${id}`));

export const createCharacter = async (input: CreateCharacterInput) =>
  characterSchema.parse(await request('/characters', json('POST', input)));

export const updateCharacter = async (id: string, input: UpdateCharacterInput) =>
  characterSchema.parse(await request(`/characters/${id}`, json('PATCH', input)));

export const selectCharacter = (characterId: string | null) =>
  request('/characters/active', json('PUT', { characterId }));

// ── Recrutement ──────────────────────────────────────────────────────────────

export const deleteCharacter = (id: string) => request(`/characters/${id}`, { method: 'DELETE' });

export const submitCharacter = async (id: string, message?: string) =>
  characterSchema.parse(await request(`/characters/${id}/submit`, json('POST', { message })));

export const withdrawCharacter = async (id: string) =>
  characterSchema.parse(await request(`/characters/${id}/withdraw`, { method: 'POST' }));

export const fetchReviewQueue = async () => characterListSchema.parse(await request('/characters/review-queue'));

export const reviewCharacter = async (id: string, input: ReviewDecisionInput) =>
  characterSchema.parse(await request(`/characters/${id}/review`, json('POST', input)));

export const fetchComments = async (id: string) =>
  characterCommentListSchema.parse(await request(`/characters/${id}/comments`));

export const postComment = async (id: string, body: string) =>
  characterCommentListSchema.parse(await request(`/characters/${id}/comments`, json('POST', { body })));
