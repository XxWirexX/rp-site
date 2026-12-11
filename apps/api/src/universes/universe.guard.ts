import { ForbiddenException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { hasRole, UNIVERSE_HEADER } from '@kataru/shared';
import { AllowWhileSuspended, RequireRole, type UniverseRequest } from './universe-context.js';
import { isSuspended, UniversesService } from './universes.service.js';

/**
 * Guard des routes « dans un univers ». Il passe *après* l'AuthGuard global
 * (Nest exécute d'abord les guards globaux, puis ceux de @UseGuards), donc
 * le joueur est déjà connu.
 *
 * 1. Il trouve l'univers courant grâce à l'en-tête `x-kataru-universe` (le slug,
 *    ajouté par le front à chaque requête) ; sans en-tête, l'univers historique.
 * 2. Il vérifie que le joueur en est membre (sinon 403 : il doit d'abord le
 *    rejoindre depuis le catalogue).
 * 3. Si la route porte @RequireRole('mj'), il vérifie le rôle, sinon 403.
 * 4. Il attache le tout à la requête, que @Universe() relit dans le contrôleur.
 *
 * Résultat : chaque service (persos, lieux, scènes…) filtre déjà par
 * `ctx.universe.id`, il n'a rien à savoir de l'en-tête. C'est l'intérêt d'un
 * guard : la règle « dans quel univers suis-je ? » est écrite une seule fois.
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
    const header = req.headers[UNIVERSE_HEADER];
    const universe = await this.universes.findBySlug(typeof header === 'string' ? header : undefined);
    const member = await this.universes.getMember(universe.id, req.user!.id);
    if (!member) throw new ForbiddenException('Rejoins cet univers pour y jouer');

    // getAllAndOverride : l'étiquette de la méthode l'emporte sur celle de la classe.
    const required = this.reflector.getAllAndOverride(RequireRole, [ctx.getHandler(), ctx.getClass()]);
    if (required && !hasRole(member.role, required)) {
      throw new ForbiddenException('Réservé au staff de l’univers');
    }

    // Suspendu : lecture seule (le staff n'est jamais suspendu, voir ModerationService).
    if (isSuspended(member) && req.method !== 'GET' && !this.reflector.getAllAndOverride(AllowWhileSuspended, [ctx.getHandler(), ctx.getClass()])) {
      const until = member.suspendedUntil!.toLocaleString('fr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
      throw new ForbiddenException(`Tu es suspendu dans cet univers jusqu’au ${until} : lecture seule`);
    }

    req.universeContext = { universe, member };
    return true;
  }
}
