import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lt } from 'drizzle-orm';
import { sessions, type Database } from '@kataru/db';
import { DATABASE } from '../database/database.module.js';
import { SESSION_TTL_MS } from './session-cookie.js';

/** On ne stocke que l'empreinte du jeton : la base seule ne permet pas de se connecter. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class SessionsService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Ouvre une session et renvoie le jeton à mettre dans le cookie. */
  async create(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await this.db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
    return { token, expiresAt };
  }

  /**
   * Vérifie un jeton. Renvoie la session si elle est valide, en la prolongeant
   * si elle a consommé plus de la moitié de sa durée (session « glissante » :
   * un joueur actif ne se fait jamais déconnecter).
   */
  async validate(token: string): Promise<{ id: string; userId: string; expiresAt: Date; renewed: boolean } | null> {
    const id = hashToken(token);
    const session = await this.db.query.sessions.findFirst({
      where: and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())),
    });
    if (!session) return null;

    if (session.expiresAt.getTime() - Date.now() < SESSION_TTL_MS / 2) {
      const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
      await this.db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
      return { id, userId: session.userId, expiresAt, renewed: true };
    }
    return { id, userId: session.userId, expiresAt: session.expiresAt, renewed: false };
  }

  async revoke(sessionId: string) {
    await this.db.delete(sessions).where(eq(sessions.id, sessionId));
  }

  /** Ménage des sessions expirées (appelé à chaque connexion ; une tâche BullMQ le fera plus tard). */
  async purgeExpired() {
    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  }
}
