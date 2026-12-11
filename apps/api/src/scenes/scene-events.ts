import type { Post } from '@kataru/shared';

/**
 * Événements internes du module scènes, émis avec l'EventEmitter de Nest.
 *
 * Concept : PostsService ne connaît pas le temps réel. Il annonce « un post a
 * été enregistré », et qui veut écoute (@OnEvent). Aujourd'hui c'est le
 * gateway Socket.IO ; demain les notifications ou l'XP, sans retoucher PostsService.
 */
export const SceneEvents = {
  /** Post créé, modifié ou supprimé. */
  postSaved: 'scene.post.saved',
  /** Titre, statut, participants… */
  updated: 'scene.updated',
  /** Qui a le droit de lire la scène a peut-être changé (retrait, passage en privée). */
  accessChanged: 'scene.access.changed',
  /** Des persos ont été invités dans la scène (à sa création ou après). */
  invited: 'scene.invited',
} as const;

export type PostSavedEvent = {
  post: Post;
  universeId: string;
  /** true à la création, false pour une modification ou une suppression. */
  created: boolean;
  /** Persos mentionnés par cette écriture et pas avant (une modif ne re-notifie pas). */
  newMentions: string[];
};
export type SceneInvitedEvent = { universeId: string; sceneId: string; actorId: string; characterIds: string[] };
export type SceneUpdatedEvent = { sceneId: string };
