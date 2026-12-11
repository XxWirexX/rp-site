import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { CharactersService } from '../characters/characters.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SceneEvents, type PostSavedEvent, type SceneInvitedEvent } from './scene-events.js';
import { ScenesService } from './scenes.service.js';

/**
 * Transforme les événements des scènes en notifications.
 *
 * Concept Nest : un *listener* est un provider comme un autre (@Injectable,
 * déclaré dans `providers`), dont les méthodes portent @OnEvent. PostsService
 * n'a pas changé d'une ligne pour qu'il existe : il annonçait déjà
 * `scene.post.saved` pour le temps réel, on s'abonne au même événement.
 *
 * `{ async: true }` : la méthode tourne après la réponse au joueur, pas avant.
 * Une notification ratée ne doit jamais faire échouer l'envoi d'un post, d'où
 * le try/catch qui se contente de journaliser.
 */
@Injectable()
export class SceneNotificationsListener {
  private readonly logger = new Logger(SceneNotificationsListener.name);

  constructor(
    private readonly notifications: NotificationsService,
    private readonly scenes: ScenesService,
    private readonly characters: CharactersService,
  ) {}

  @OnEvent(SceneEvents.postSaved, { async: true })
  async onPostSaved({ post, universeId, created, newMentions }: PostSavedEvent) {
    try {
      const actorId = post.author?.id ?? null;
      const mentioned = new Set<string>();

      // 1. Mentions : seulement les joueurs qui peuvent lire la scène (une scène privée reste privée).
      if (newMentions.length > 0) {
        const briefs = await this.characters.briefs(universeId, newMentions);
        const readers = await this.scenes.readers(post.sceneId, universeId, [...briefs.values()].map((b) => b.ownerId));
        for (const c of briefs.values()) {
          if (!readers.has(c.ownerId) || c.ownerId === actorId) continue;
          mentioned.add(c.ownerId);
          await this.notifications.notify({ universeId, userId: c.ownerId, kind: 'mention', actorId, sceneId: post.sceneId, postId: post.id, characterId: c.id });
        }
      }

      // 2. Réponse : un nouveau post du récit prévient les autres joueurs de la scène
      //    (sauf ceux qui viennent déjà d'être notifiés pour une mention).
      if (created && post.kind !== 'ooc') {
        for (const userId of await this.scenes.participantUserIds(post.sceneId)) {
          if (userId === actorId || mentioned.has(userId)) continue;
          await this.notifications.notify({ universeId, userId, kind: 'reply', actorId, sceneId: post.sceneId, postId: post.id });
        }
      }
    } catch (e) {
      this.logger.error(e);
    }
  }

  @OnEvent(SceneEvents.invited, { async: true })
  async onInvited({ universeId, sceneId, actorId, characterIds }: SceneInvitedEvent) {
    try {
      const briefs = await this.characters.briefs(universeId, characterIds);
      for (const c of briefs.values()) {
        await this.notifications.notify({ universeId, userId: c.ownerId, kind: 'invite', actorId, sceneId, characterId: c.id });
      }
    } catch (e) {
      this.logger.error(e);
    }
  }
}
