/** `%` et `_` sont des jokers pour LIKE : on les échappe dans ce que tape le joueur. */
export const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Le motif ILIKE « contient ce texte ». */
export const contains = (q: string) => `%${likeEscape(q.trim())}%`;
