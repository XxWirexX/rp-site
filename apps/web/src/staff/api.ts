import { memberListSchema, reportListSchema, sanctionListSchema, staffActionListSchema, type CreateSanctionInput, type HandleReportInput, type UniverseRole } from '@kataru/shared';
import { request } from '../auth/api';

export const fetchMembers = async () => memberListSchema.parse(await request('/staff/members'));
export const setMemberRole = async (userId: string, role: UniverseRole) =>
  memberListSchema.parse(await request(`/staff/members/${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) }));
export const fetchJournal = async (before?: string) =>
  staffActionListSchema.parse(await request(`/staff/journal${before ? `?before=${before}` : ''}`));

export const fetchReports = async (status: 'open' | 'handled') => reportListSchema.parse(await request(`/staff/reports?status=${status}`));
export const handleReport = async (id: string, input: HandleReportInput) =>
  reportListSchema.parse(await request(`/staff/reports/${id}`, { method: 'POST', body: JSON.stringify(input) }));
export const createSanction = async (input: CreateSanctionInput) =>
  sanctionListSchema.parse(await request('/staff/sanctions', { method: 'POST', body: JSON.stringify(input) }));
export const fetchSanctions = async (userId: string) => sanctionListSchema.parse(await request(`/staff/members/${userId}/sanctions`));
export const liftSanction = async (id: string) => sanctionListSchema.parse(await request(`/staff/sanctions/${id}`, { method: 'DELETE' }));
