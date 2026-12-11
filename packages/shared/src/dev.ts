/** Outils de la phase de dev (voir apps/api/src/dev). */
export type DevStatus = { enabled: boolean };

/** Ce que « remettre mon profil à zéro » a effacé. */
export type DevResetResult = { characters: number; scenes: number; posts: number };
