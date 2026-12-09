import { Body, Controller, Get, Patch } from '@nestjs/common';
import { updateProfileSchema, type Me, type UpdateProfileInput } from '@kataru/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { UsersService } from './users.service.js';

/**
 * Pas de @Public() ici : ces routes passent par l'AuthGuard global, donc
 * seul un joueur connecté peut les appeler, et @CurrentUser() le donne.
 */
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** GET /api/users/me : mon profil (401 si pas connecté). */
  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<Me> {
    return this.users.getMe(user.id);
  }

  /** PATCH /api/users/me : modifier pseudo, nom affiché, avatar, fuseau. */
  @Patch('me')
  update(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: UpdateProfileInput,
  ): Promise<Me> {
    return this.users.updateProfile(user.id, body);
  }
}
