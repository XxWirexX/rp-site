import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from '../notifications/notifications.service.js';
import { CharacterEvents, type CharacterReviewedEvent } from './character-events.js';

/** Prévient le joueur quand le staff statue sur sa fiche ou la commente. */
@Injectable()
export class CharacterNotificationsListener {
  private readonly logger = new Logger(CharacterNotificationsListener.name);

  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent(CharacterEvents.reviewed, { async: true })
  async onReviewed(e: CharacterReviewedEvent) {
    try {
      await this.notifications.notify({
        universeId: e.universeId,
        userId: e.ownerId,
        kind: 'review',
        actorId: e.actorId,
        characterId: e.characterId,
        detail: e.outcome,
      });
    } catch (err) {
      this.logger.error(err);
    }
  }
}
