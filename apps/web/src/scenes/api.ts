import type { LocationPresence } from '@kataru/shared';
import {
  locationListSchema,
  locationSchema,
  postPageSchema,
  postRevisionListSchema,
  postSchema,
  sceneListSchema,
  sceneSchema,
  type CreateLocationInput,
  type CreatePostInput,
  type CreateSceneInput,
  type UpdateLocationInput,
  type UpdateSceneInput,
} from '@kataru/shared';
import { request } from '../auth/api';

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

// ── Lieux ────────────────────────────────────────────────────────────────────

export const fetchLocations = async () => locationListSchema.parse(await request('/locations'));
export const createLocation = async (input: CreateLocationInput) =>
  locationSchema.parse(await request('/locations', json('POST', input)));
export const updateLocation = async (id: string, input: UpdateLocationInput) =>
  locationSchema.parse(await request(`/locations/${id}`, json('PATCH', input)));
export const fetchLocationPresence = async () => (await request('/locations/presence')) as LocationPresence;
export const deleteLocation = (id: string) => request(`/locations/${id}`, { method: 'DELETE' });

// ── Scènes ───────────────────────────────────────────────────────────────────

export const fetchScenes = async (locationId: string) =>
  sceneListSchema.parse(await request(`/scenes?locationId=${locationId}`));
export const fetchScene = async (id: string) => sceneSchema.parse(await request(`/scenes/${id}`));
export const createScene = async (input: CreateSceneInput) => sceneSchema.parse(await request('/scenes', json('POST', input)));
export const updateScene = async (id: string, input: UpdateSceneInput) =>
  sceneSchema.parse(await request(`/scenes/${id}`, json('PATCH', input)));
export const inviteToScene = async (id: string, characterId: string) =>
  sceneSchema.parse(await request(`/scenes/${id}/participants`, json('POST', { characterId })));
export const removeFromScene = (id: string, characterId: string) =>
  request(`/scenes/${id}/participants/${characterId}`, { method: 'DELETE' });

// ── Posts ────────────────────────────────────────────────────────────────────

export type Channel = 'story' | 'ooc';

export const fetchPosts = async (sceneId: string, channel: Channel, before?: string) =>
  postPageSchema.parse(
    await request(`/scenes/${sceneId}/posts?channel=${channel}${before ? `&before=${before}` : ''}`),
  );
export const reportPost = (sceneId: string, postId: string, reason: string) =>
  request(`/scenes/${sceneId}/posts/${postId}/report`, json('POST', { reason }));
export const createPost = async (sceneId: string, input: CreatePostInput) =>
  postSchema.parse(await request(`/scenes/${sceneId}/posts`, json('POST', input)));
export const updatePost = async (sceneId: string, postId: string, body: string) =>
  postSchema.parse(await request(`/scenes/${sceneId}/posts/${postId}`, json('PATCH', { body })));
export const deletePost = async (sceneId: string, postId: string) =>
  postSchema.parse(await request(`/scenes/${sceneId}/posts/${postId}`, { method: 'DELETE' }));
export const fetchRevisions = async (sceneId: string, postId: string) =>
  postRevisionListSchema.parse(await request(`/scenes/${sceneId}/posts/${postId}/revisions`));
