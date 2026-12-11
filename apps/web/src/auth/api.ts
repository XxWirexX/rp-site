import { UNIVERSE_HEADER, meSchema, type LoginInput, type Me, type RegisterInput, type UpdateProfileInput } from '@kataru/shared';

/** Erreur renvoyée par l'API, avec les erreurs par champ quand la validation échoue. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: Record<string, string[] | undefined> = {},
  ) {
    super(message);
  }
}

/** L'univers dans lequel on joue (son slug) : envoyé avec chaque requête. */
let currentUniverse: string | null = null;
export function setRequestUniverse(slug: string | null) {
  currentUniverse = slug;
}

export async function request(path: string, init?: RequestInit): Promise<unknown> {
  const headers: Record<string, string> = {};
  if (init?.body) headers['Content-Type'] = 'application/json';
  if (currentUniverse) headers[UNIVERSE_HEADER] = currentUniverse;
  const res = await fetch(`/api${path}`, { ...init, headers });
  if (res.status === 204) return null;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const b = (body ?? {}) as { message?: string; errors?: { fieldErrors?: Record<string, string[]> } };
    throw new ApiError(res.status, b.message ?? `HTTP ${res.status}`, b.errors?.fieldErrors);
  }
  return body;
}

/** Le joueur connecté, ou null si personne ne l'est. */
export async function fetchMe(): Promise<Me | null> {
  try {
    return meSchema.parse(await request('/users/me'));
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

export const fetchProviders = async () => (await request('/auth/providers')) as { email: boolean; discord: boolean };

export const register = async (input: RegisterInput) =>
  meSchema.parse(await request('/auth/register', { method: 'POST', body: JSON.stringify(input) }));

export const login = async (input: LoginInput) =>
  meSchema.parse(await request('/auth/login', { method: 'POST', body: JSON.stringify(input) }));

export const logout = () => request('/auth/logout', { method: 'POST' });

export const updateProfile = async (input: UpdateProfileInput) =>
  meSchema.parse(await request('/users/me', { method: 'PATCH', body: JSON.stringify(input) }));
