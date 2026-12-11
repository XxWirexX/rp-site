import { hrpChannelListSchema, hrpMessagePageSchema, hrpMessageSchema, type CreateHrpChannelInput } from '@kataru/shared';
import { request } from '../auth/api';

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const fetchChannels = async () => hrpChannelListSchema.parse(await request('/hrp/channels'));
export const createChannel = async (input: CreateHrpChannelInput) => hrpChannelListSchema.parse(await request('/hrp/channels', json('POST', input)));
export const deleteChannel = async (id: string) => hrpChannelListSchema.parse(await request(`/hrp/channels/${id}`, { method: 'DELETE' }));
export const fetchMessages = async (channelId: string, before?: string) =>
  hrpMessagePageSchema.parse(await request(`/hrp/channels/${channelId}/messages${before ? `?before=${before}` : ''}`));
export const postMessage = async (channelId: string, body: string) =>
  hrpMessageSchema.parse(await request(`/hrp/channels/${channelId}/messages`, json('POST', { body })));
export const editMessage = async (channelId: string, id: string, body: string) =>
  hrpMessageSchema.parse(await request(`/hrp/channels/${channelId}/messages/${id}`, json('PATCH', { body })));
export const deleteMessage = async (channelId: string, id: string) =>
  hrpMessageSchema.parse(await request(`/hrp/channels/${channelId}/messages/${id}`, { method: 'DELETE' }));
export const markChannelRead = (channelId: string) => request(`/hrp/channels/${channelId}/read`, { method: 'POST' });
