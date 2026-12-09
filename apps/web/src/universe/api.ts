import {
  characterListSchema,
  characterSchema,
  universeViewSchema,
  type CreateCharacterInput,
  type SheetTemplate,
  type UpdateCharacterInput,
  type UpdateUniverseInput,
} from '@kataru/shared';
import { request } from '../auth/api';

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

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
