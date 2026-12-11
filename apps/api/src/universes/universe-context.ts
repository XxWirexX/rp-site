import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UniverseRole } from '@kataru/shared';
import type { UniverseMember, UniverseRow } from '@kataru/db';
import type { AuthedRequest } from '../auth/current-user.decorator.js';

/** Ce que l'UniverseGuard attache à la requête : l'univers courant et ma place dedans. */
export interface UniverseContext {
  universe: UniverseRow;
  member: UniverseMember;
}

export type UniverseRequest = AuthedRequest & { universeContext?: UniverseContext };

/**
 * Concept Nest : `Reflector.createDecorator` fabrique un décorateur typé qui
 * pose une étiquette sur une route (comme @Public() avec SetMetadata, mais en
 * plus court et typé). L'UniverseGuard la relit pour savoir quel rôle exiger.
 *
 *   @RequireRole('mj')
 *   @Put('sheet-template')
 *   updateTemplate() { … }
 */
export const RequireRole = Reflector.createDecorator<UniverseRole>();

/**
 * Un joueur suspendu est en lecture seule : l'UniverseGuard refuse toutes ses
 * requêtes qui écrivent (POST, PATCH, PUT, DELETE). `@AllowWhileSuspended()`
 * fait une exception pour une route anodine (marquer ses notifications lues…).
 */
export const AllowWhileSuspended = Reflector.createDecorator<true>({ transform: () => true });

/**
 * `@Universe() ctx: UniverseContext` dans un contrôleur protégé par
 * l'UniverseGuard donne l'univers courant et le membre (rôle, perso actif).
 */
export const Universe = createParamDecorator((_data: unknown, ctx: ExecutionContext): UniverseContext => {
  const req = ctx.switchToHttp().getRequest<UniverseRequest>();
  return req.universeContext!;
});
