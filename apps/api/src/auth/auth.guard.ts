import { Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { IS_PUBLIC } from './public.decorator.js';
import { SESSION_COOKIE, setSessionCookie } from './session-cookie.js';
import { SessionsService } from './sessions.service.js';
import type { AuthedRequest } from './current-user.decorator.js';

/**
 * Concept Nest : un **Guard** décide si une requête a le droit d'atteindre
 * la route. Il s'exécute avant le contrôleur ; s'il lève une exception,
 * le contrôleur n'est jamais appelé.
 *
 * Celui-ci est enregistré comme guard *global* (voir AuthModule, APP_GUARD) :
 * il s'applique à toutes les routes de l'API, sauf celles marquées @Public().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    // Les guards globaux s'appliquent aussi aux gateways WebSocket : ceux-là
    // authentifient eux-mêmes la connexion (voir ScenesGateway.handleConnection).
    if (ctx.getType() !== 'http') return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);

    const token: unknown = req.cookies?.[SESSION_COOKIE];
    const session = typeof token === 'string' ? await this.sessions.validate(token) : null;

    if (session) {
      // Même sur une route publique, on attache le joueur s'il est connecté
      // (utile pour lier Discord à un compte existant, par exemple).
      req.user = { id: session.userId, sessionId: session.id };
      if (session.renewed) {
        setSessionCookie(ctx.switchToHttp().getResponse<Response>(), token as string, session.expiresAt);
      }
      return true;
    }

    if (isPublic) return true;
    throw new UnauthorizedException('Connexion requise');
  }
}
