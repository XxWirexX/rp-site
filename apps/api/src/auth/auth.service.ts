import { Injectable, UnauthorizedException } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import type { LoginInput, RegisterInput } from '@kataru/shared';
import { UsersService } from '../users/users.service.js';
import { SessionsService } from './sessions.service.js';

/**
 * Hash « leurre » : quand l'email n'existe pas, on vérifie quand même le mot
 * de passe contre ce hash, pour que la réponse prenne le même temps. Sinon,
 * en chronométrant, on pourrait deviner quels emails ont un compte.
 */
const DUMMY_HASH = hash('kataru-dummy-password');

@Injectable()
export class AuthService {
  // Concept Nest : AuthService reçoit UsersService alors qu'il vient d'un
  // autre module. Ça marche parce que AuthModule importe UsersModule, qui
  // l'exporte.
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
  ) {}

  /** Inscription par email : crée le compte puis ouvre une session. */
  async register(input: RegisterInput) {
    const user = await this.users.create({
      email: input.email,
      // argon2id avec les paramètres par défaut recommandés (OWASP).
      passwordHash: await hash(input.password),
      username: input.username,
      displayName: input.displayName ?? input.username,
      timezone: input.timezone,
    });
    return { userId: user.id, session: await this.sessions.create(user.id) };
  }

  async login(input: LoginInput) {
    const user = await this.users.findByEmail(input.email);
    const ok = await verify(user?.passwordHash ?? (await DUMMY_HASH), input.password);
    // Même message dans tous les cas : on ne dit pas si c'est l'email ou le mot de passe.
    if (!user?.passwordHash || !ok) throw new UnauthorizedException('Email ou mot de passe incorrect');

    void this.sessions.purgeExpired().catch(() => undefined);
    return { userId: user.id, session: await this.sessions.create(user.id) };
  }

  /** Ouvre une session pour un joueur déjà identifié (après Discord, par exemple). */
  openSession(userId: string) {
    return this.sessions.create(userId);
  }

  async logout(sessionId: string) {
    await this.sessions.revoke(sessionId);
  }
}
