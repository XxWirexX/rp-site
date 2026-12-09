import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

/** Ce que l'AuthGuard attache à la requête une fois la session vérifiée. */
export interface AuthUser {
  id: string;
  sessionId: string;
}

export type AuthedRequest = Request & { user?: AuthUser };

/**
 * Concept Nest : un **décorateur de paramètre**. Dans un contrôleur,
 * `@CurrentUser() user: AuthUser` donne le joueur connecté, comme
 * `@Body()` donne le corps de la requête.
 */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<AuthedRequest>();
  // L'AuthGuard garantit que user existe sur toute route non @Public().
  return req.user!;
});
