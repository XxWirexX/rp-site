import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasRole } from '@kataru/shared';
import { RequireRole, type UniverseRequest } from './universe-context.js';
import { UniversesService } from './universes.service.js';

/**
 * Guard des routes « dans un univers ». Il passe *après* l'AuthGuard global
 * (Nest exécute d'abord les guards globaux, puis ceux de @UseGuards), donc
 * le joueur est déjà connu.
 *
 * 1. Il trouve l'univers courant (le seul du MVP ; plus tard, lu depuis l'URL).
 * 2. Il inscrit le joueur dans l'univers s'il n'y est pas encore.
 * 3. Si la route porte @RequireRole('mj'), il vérifie le rôle, sinon 403.
 * 4. Il attache le tout à la requête, que @Universe() relit dans le contrôleur.
 *
 * Concept Nest : contrairement à l'AuthGuard (global, APP_GUARD), celui-ci
 * s'active seulement là où on écrit `@UseGuards(UniverseGuard)`.
 */
@Injectable()
export class UniverseGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly universes: UniversesService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<UniverseRequest>();
    const universe = await this.universes.getDefault();
    const member = await this.universes.ensureMember(universe.id, req.user!.id);

    // getAllAndOverride : l'étiquette de la méthode l'emporte sur celle de la classe.
    const required = this.reflector.getAllAndOverride(RequireRole, [ctx.getHandler(), ctx.getClass()]);
    if (required && !hasRole(member.role, required)) {
      throw new ForbiddenException('Réservé au staff de l’univers');
    }

    req.universeContext = { universe, member };
    return true;
  }
}
