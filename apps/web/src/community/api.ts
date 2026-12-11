import {
  dmContactListSchema,
  dmConversationListSchema,
  dmConversationSchema,
  dmMessagePageSchema,
  dmMessageSchema,
  hrpChannelListSchema,
  hrpMessagePageSchema,
  hrpMessageSchema,
  type CreateHrpChannelInput,
  type StartDmInput,
} from '@kataru/shared';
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

// ── Messages privés ─────────────────────────────────────────────────────────

export const fetchContacts = async () => dmContactListSchema.parse(await request('/dm/contacts'));
export const fetchConversations = async () => dmConversationListSchema.parse(await request('/dm/conversations'));
export const startConversation = async (input: StartDmInput) => dmConversationSchema.parse(await request('/dm/conversations', json('POST', input)));
export const fetchDms = async (conversationId: string, before?: string) =>
  dmMessagePageSchema.parse(await request(`/dm/conversations/${conversationId}/messages${before ? `?before=${before}` : ''}`));
export const postDm = async (conversationId: string, body: string) =>
  dmMessageSchema.parse(await request(`/dm/conversations/${conversationId}/messages`, json('POST', { body })));
export const editDm = async (conversationId: string, id: string, body: string) =>
  dmMessageSchema.parse(await request(`/dm/conversations/${conversationId}/messages/${id}`, json('PATCH', { body })));
export const deleteDm = async (conversationId: string, id: string) =>
  dmMessageSchema.parse(await request(`/dm/conversations/${conversationId}/messages/${id}`, { method: 'DELETE' }));
export const markConversationRead = (conversationId: string) => request(`/dm/conversations/${conversationId}/read`, { method: 'POST' });
export const leaveConversation = (conversationId: string) => request(`/dm/conversations/${conversationId}/leave`, { method: 'POST' });
