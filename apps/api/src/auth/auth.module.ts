import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { DiscordService } from './discord.service.js';
import { SessionsService } from './sessions.service.js';

/**
 * Module d'authentification : inscription, connexion, sessions, Discord.
 *
 * Concepts Nest :
 * - `imports: [UsersModule]` : on a besoin d'UsersService, que UsersModule exporte.
 * - `{ provide: APP_GUARD, useClass: AuthGuard }` : enregistre AuthGuard comme
 *   guard global. Toutes les routes de toute l'API sont protégées, sauf @Public().
 * - ThrottlerModule : limiteur de débit, utilisé sur login et register.
 */
@Module({
  imports: [UsersModule, ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])],
  controllers: [AuthController],
  providers: [AuthService, SessionsService, DiscordService, { provide: APP_GUARD, useClass: AuthGuard }],
  // Le temps réel (ScenesGateway) vérifie lui-même le cookie de session à la connexion.
  exports: [SessionsService],
})
export class AuthModule {}
