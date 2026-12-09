/**
 * Renvoie le nom de la contrainte d'unicité violée (code Postgres 23505),
 * ou null si l'erreur est autre chose. Drizzle enveloppe l'erreur de `pg`
 * dans `cause`, d'où la boucle.
 */
export function uniqueViolation(error: unknown): string | null {
  let e: unknown = error;
  while (e && typeof e === 'object') {
    const pgError = e as { code?: string; constraint?: string; cause?: unknown };
    if (pgError.code === '23505') return pgError.constraint ?? 'unknown';
    e = pgError.cause;
  }
  return null;
}
