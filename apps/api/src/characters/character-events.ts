/**
 * Événements internes du module personnages (voir scene-events.ts pour le principe).
 */
export const CharacterEvents = {
  /** Le staff a statué sur une fiche, ou l'a commentée. */
  reviewed: 'character.reviewed',
} as const;

export type CharacterReviewedEvent = {
  universeId: string;
  characterId: string;
  ownerId: string;
  /** Qui a statué (membre du staff). */
  actorId: string;
  /** approved, changes_requested, rejected, changes_approved, changes_rejected ou comment. */
  outcome: string;
};
