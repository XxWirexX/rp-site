import { Body, Controller, Get, HttpCode, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { Response } from 'express';
import { loginSchema, registerSchema, type LoginInput, type Me, type RegisterInput } from '@kataru/shared';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { CurrentUser, type AuthedRequest, type AuthUser } from './current-user.decorator.js';
import { DiscordAuthError, DiscordService } from './discord.service.js';
import { Public } from './public.decorator.js';
import {
  OAUTH_STATE_COOKIE,
  baseCookieOptions,
  clearSessionCookie,
  setSessionCookie,
} from './session-cookie.js';

/**
 * Les routes /api/auth/*. Le contrôleur reste fin : il lit la requête,
 * appelle le service, pose ou efface le cookie. La logique est dans les services.
 *
 * `@Res({ passthrough: true })` donne accès à la réponse Express (pour les
 * cookies) tout en laissant Nest envoyer la valeur retournée en JSON.
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
    private readonly discord: DiscordService,
    private readonly config: ConfigService,
  ) {}

  /** GET /api/auth/providers : ce que le front doit proposer (bouton Discord ou non). */
  @Public()
  @Get('providers')
  providers() {
    return { email: true, discord: this.discord.enabled };
  }

  /** POST /api/auth/register : créer un compte et être connecté directement. */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Me> {
    const { userId, session } = await this.auth.register(body);
    setSessionCookie(res, session.token, session.expiresAt);
    return this.users.getMe(userId);
  }

  /** POST /api/auth/login : 10 essais par minute et par IP, contre le bruteforce. */
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Me> {
    const { userId, session } = await this.auth.login(body);
    setSessionCookie(res, session.token, session.expiresAt);
    return this.users.getMe(userId);
  }

  /** POST /api/auth/logout : supprime la session côté serveur et le cookie. */
  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(user.sessionId);
    clearSessionCookie(res);
  }

  /** GET /api/auth/discord : redirige vers Discord (étape 1 de l'OAuth). */
  @Public()
  @Get('discord')
  discordStart(@Res() res: Response) {
    // Le `state` est un secret à usage unique gardé dans un cookie : au retour,
    // on vérifie que Discord nous renvoie le même. Ça empêche un site tiers
    // de nous faire connecter à *son* compte Discord (CSRF de connexion).
    const state = randomBytes(16).toString('base64url');
    const url = this.discord.authorizeUrl(state);
    res.cookie(OAUTH_STATE_COOKIE, state, { ...baseCookieOptions(), maxAge: 10 * 60 * 1000 });
    res.redirect(url);
  }

  /** GET /api/auth/discord/callback : Discord renvoie le joueur ici (étapes 2 à 4). */
  @Public()
  @Get('discord/callback')
  async discordCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: AuthedRequest,
    @Res() res: Response,
  ) {
    // Par défaut on revient à la racine du site qui a reçu le callback (même
    // origine que l'API, en dev via le proxy Vite comme en prod via nginx).
    const webUrl = this.config.get<string>('WEB_URL') ?? '';
    const expected: unknown = req.cookies?.[OAUTH_STATE_COOKIE];
    res.clearCookie(OAUTH_STATE_COOKIE, baseCookieOptions());

    try {
      if (error || !code) throw new DiscordAuthError('denied');
      if (typeof expected !== 'string' || !state || !safeEqual(expected, state)) {
        throw new DiscordAuthError('invalid_state');
      }
      const userId = await this.discord.handleCallback(code, req.user?.id);
      // Si on vient de lier Discord à la session en cours, pas besoin d'en rouvrir une.
      if (req.user?.id !== userId) {
        const session = await this.auth.openSession(userId);
        setSessionCookie(res, session.token, session.expiresAt);
      }
      res.redirect(`${webUrl}/?auth=ok`);
    } catch (e) {
      const reason = e instanceof DiscordAuthError ? e.code : 'unknown';
      res.redirect(`${webUrl}/?auth_error=${reason}`);
    }
  }
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
