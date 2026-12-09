import type { CookieOptions, Response } from 'express';

export const SESSION_COOKIE = 'kataru_session';
export const OAUTH_STATE_COOKIE = 'kataru_oauth_state';

/** Durée de vie d'une session : 30 jours, prolongée quand le joueur revient. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const isProd = () => process.env.NODE_ENV === 'production';

/**
 * - httpOnly : le JavaScript de la page ne peut pas lire le cookie (protège contre le vol par XSS).
 * - sameSite lax : le cookie n'est pas envoyé par les POST venant d'un autre site (protège contre le CSRF).
 * - secure en prod : uniquement en HTTPS.
 */
export function baseCookieOptions(): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: isProd(), path: '/' };
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie(SESSION_COOKIE, token, { ...baseCookieOptions(), expires: expiresAt });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, baseCookieOptions());
}
