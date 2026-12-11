import { Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { DevResetResult, DevStatus } from '@kataru/shared';
import { CurrentUser, type AuthUser } from '../auth/current-user.decorator.js';
import { DevService } from './dev.service.js';
import { DevToolsGuard, devToolsEnabled } from './dev-tools.guard.js';

@Controller('dev')
export class DevController {
  constructor(
    private readonly dev: DevService,
    private readonly config: ConfigService,
  ) {}

  /** GET /api/dev : le front s'en sert pour afficher (ou non) la zone de dev. */
  @Get()
  status(): DevStatus {
    return { enabled: devToolsEnabled(this.config) };
  }

  /** POST /api/dev/reset-me : efface mes données de jeu (voir DevService). */
  @Post('reset-me')
  @HttpCode(200)
  @UseGuards(DevToolsGuard)
  resetMe(@CurrentUser() user: AuthUser): Promise<DevResetResult> {
    return this.dev.resetUser(user.id);
  }
}
