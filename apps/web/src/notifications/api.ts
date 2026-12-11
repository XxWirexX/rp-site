import { notificationPageSchema, sceneListSchema, type MarkReadInput } from '@kataru/shared';
import { request } from '../auth/api';

export const fetchNotifications = async () => notificationPageSchema.parse(await request('/notifications'));
export const markRead = async (input: MarkReadInput) =>
  notificationPageSchema.parse(await request('/notifications/read', { method: 'POST', body: JSON.stringify(input) }));

/** Les scènes où c'est à moi d'écrire. */
export const fetchToReply = async () => sceneListSchema.parse(await request('/scenes/to-reply'));
/** Les scènes où j'ai un perso. */
export const fetchMyScenes = async () => sceneListSchema.parse(await request('/scenes?mine=true&status=ongoing'));
