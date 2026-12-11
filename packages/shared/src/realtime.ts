import type { Notification } from './notifications.js';
import type { DmMessage, HrpMessage } from './community.js';
import type { Post } from './scenes.js';

/**
 * Contrat du temps réel (Socket.IO) entre l'API et le front.
 * Les posts sont toujours *écrits* par l'API REST (le fil persistant) ;
 * le temps réel ne fait que prévenir les gens qui regardent la scène.
 */

/** Quelqu'un qui regarde une scène en ce moment. */
export type Viewer = { id: string; username: string; displayName: string };

export type TypingPayload = {
  sceneId: string;
  channel: 'story' | 'ooc';
  user: Viewer;
  /** Le perso au nom duquel il écrit (récit), sinon null. */
  characterName: string | null;
};

/** Événements envoyés par le serveur. */
export interface ServerToClientEvents {
  /** Post créé, modifié ou supprimé. `canEdit`/`canDelete` y valent false : chaque client les recalcule (forViewer). */
  'post:upsert': (post: Post) => void;
  /** Qui regarde la scène (mise à jour complète à chaque arrivée ou départ). */
  'scene:presence': (payload: { sceneId: string; viewers: Viewer[] }) => void;
  'scene:typing': (payload: TypingPayload) => void;
  /** Titre, statut, participants… ont changé : il faut recharger la scène. */
  'scene:updated': (payload: { sceneId: string }) => void;
  /** Je n'ai plus accès à la scène (retiré d'une scène privée). */
  'scene:kicked': (payload: { sceneId: string }) => void;
  /** Une notification pour moi (envoyée à toutes mes connexions ouvertes). */
  'notification:new': (notification: Notification) => void;
  /** Message HRP créé, modifié ou supprimé (envoyé à tous les membres de l'univers). Droits neutres : voir hrpForViewer. */
  'hrp:message': (message: HrpMessage) => void;
  /** Message privé créé, modifié ou supprimé (envoyé aux participants). `mine` neutre : voir dmForViewer. */
  'dm:message': (message: DmMessage) => void;
}

export type JoinAck = { ok: true } | { ok: false; error: string };

/** Événements envoyés par le client. */
export interface ClientToServerEvents {
  'scene:join': (payload: { sceneId: string }, ack: (res: JoinAck) => void) => void;
  'scene:leave': (payload: { sceneId: string }) => void;
  'scene:typing': (payload: { sceneId: string; channel: 'story' | 'ooc'; characterId: string | null }) => void;
}

/** Les droits sur un post reçu en direct, recalculés pour le joueur qui le reçoit. */
export function forViewer(post: Post, meId: string, isStaff: boolean): Post {
  const mine = post.author?.id === meId;
  return {
    ...post,
    canEdit: mine && !post.deleted && post.kind !== 'roll',
    canDelete: (mine || isStaff) && !post.deleted,
  };
}

/** Qui est présent dans chaque lieu (GET /api/locations/presence). */
export type LocationPresence = Record<string, Viewer[]>;
