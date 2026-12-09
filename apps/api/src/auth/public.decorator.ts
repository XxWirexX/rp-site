import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'kataru:isPublic';

/**
 * Concept Nest : un **décorateur** maison qui pose une étiquette (metadata)
 * sur une route. L'AuthGuard lit cette étiquette : les routes marquées
 * @Public() sont accessibles sans être connecté, toutes les autres exigent
 * une session. On protège donc par défaut, et on ouvre explicitement.
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
