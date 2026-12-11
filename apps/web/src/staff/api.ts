import { memberListSchema, staffActionListSchema, type UniverseRole } from '@kataru/shared';
import { request } from '../auth/api';

export const fetchMembers = async () => memberListSchema.parse(await request('/staff/members'));
export const setMemberRole = async (userId: string, role: UniverseRole) =>
  memberListSchema.parse(await request(`/staff/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }));
export const fetchJournal = async (before?: string) =>
  staffActionListSchema.parse(await request(`/staff/journal${before ? `?before=${before}` : ''}`));
