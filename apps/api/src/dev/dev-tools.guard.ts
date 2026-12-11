import { Injectable, NotFoundException, type CanActivate } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Les outils de dev sont-ils allumés ? (`DEV_TOOLS=true` dans l'environnement) */
export function devToolsEnabled(config: ConfigService): boolean {
  return config.get<string>('DEV_TOOLS') === 'true';
}

/**
 * Concept Nest : un **guard**, appelé avant la méthode du contrôleur. S'il
 * renvoie false ou lève une exception, la route ne s'exécute pas.
 * On l'a déjà croisé en global (AuthGuard) ; celui-ci se pose sur une seule
 * route avec `@UseGuards(DevToolsGuard)`.
 *
 * Outils éteints → 404 : pour le reste du monde, la route n'existe pas.
 */
@Injectable()
export class DevToolsGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(): boolean {
    if (!devToolsEnabled(this.config)) throw new NotFoundException();
    return true;
  }
}
