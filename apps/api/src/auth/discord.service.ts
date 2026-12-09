import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq } from 'drizzle-orm';
import { oauthAccounts, type Database } from '@kataru/db';
import { DATABASE } from '../database/database.module.js';
import { UsersService } from '../users/users.service.js';

/** Ce que renvoie https://discord.com/api/users/@me (champs utiles seulement). */
interface DiscordUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
  email?: string | null;
  verified?: boolean;
}

/** Erreur « attendue » du parcours Discord : son code part dans l'URL de retour du front. */
export class DiscordAuthError extends Error {
  constructor(public readonly code: 'denied' | 'invalid_state' | 'discord_unreachable' | 'email_taken' | 'already_linked') {
    super(code);
  }
}

/**
 * Connexion avec Discord, en OAuth2 « authorization code » :
 * 1. on redirige le joueur vers Discord avec notre client_id et un `state` aléatoire ;
 * 2. Discord le renvoie sur notre callback avec un `code` ;
 * 3. on échange ce code contre un access token (serveur à serveur, avec notre secret) ;
 * 4. avec ce token, on lit son profil Discord, puis on connecte, lie ou crée le compte.
 */
@Injectable()
export class DiscordService {
  private readonly logger = new Logger(DiscordService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersService,
    @Inject(DATABASE) private readonly db: Database,
  ) {}

  get enabled(): boolean {
    return Boolean(this.config.get('DISCORD_CLIENT_ID') && this.config.get('DISCORD_CLIENT_SECRET'));
  }

  private get redirectUri(): string {
    return this.config.get('DISCORD_REDIRECT_URI') ?? 'http://localhost:5173/api/auth/discord/callback';
  }

  /** Étape 1 : l'URL Discord vers laquelle on envoie le joueur. */
  authorizeUrl(state: string): string {
    if (!this.enabled) throw new ServiceUnavailableException("La connexion Discord n'est pas configurée");
    const params = new URLSearchParams({
      client_id: this.config.getOrThrow('DISCORD_CLIENT_ID'),
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'identify email',
      state,
      prompt: 'none',
    });
    return `https://discord.com/oauth2/authorize?${params}`;
  }

  /**
   * Étapes 3 et 4. Renvoie l'id du joueur Kataru à connecter.
   * `currentUserId` est renseigné si quelqu'un est déjà connecté : dans ce cas
   * on *lie* Discord à son compte au lieu d'en créer un.
   */
  async handleCallback(code: string, currentUserId: string | undefined): Promise<string> {
    const profile = await this.fetchProfile(code);

    const existing = await this.db.query.oauthAccounts.findFirst({
      where: and(eq(oauthAccounts.provider, 'discord'), eq(oauthAccounts.providerAccountId, profile.id)),
    });

    if (existing) {
      if (currentUserId && existing.userId !== currentUserId) throw new DiscordAuthError('already_linked');
      return existing.userId;
    }

    if (currentUserId) {
      await this.link(currentUserId, profile.id);
      return currentUserId;
    }

    // Nouveau joueur. On ne fusionne pas automatiquement avec un compte qui
    // a le même email : il faut se connecter d'abord, puis lier Discord.
    // Sinon, quiconque contrôle un Discord avec cet email prendrait le compte.
    const email = profile.verified && profile.email ? profile.email.toLowerCase() : null;
    if (email && (await this.users.findByEmail(email))) throw new DiscordAuthError('email_taken');

    const user = await this.users.create({
      email,
      username: await this.users.availableUsername(profile.username),
      displayName: profile.global_name ?? profile.username,
      avatarUrl: profile.avatar
        ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png?size=256`
        : null,
    });
    await this.link(user.id, profile.id);
    return user.id;
  }

  private async link(userId: string, discordId: string) {
    await this.db.insert(oauthAccounts).values({ provider: 'discord', providerAccountId: discordId, userId });
  }

  private async fetchProfile(code: string): Promise<DiscordUser> {
    try {
      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.config.getOrThrow('DISCORD_CLIENT_ID'),
          client_secret: this.config.getOrThrow('DISCORD_CLIENT_SECRET'),
          grant_type: 'authorization_code',
          code,
          redirect_uri: this.redirectUri,
        }),
      });
      if (!tokenRes.ok) throw new Error(`token ${tokenRes.status}: ${await tokenRes.text()}`);
      const { access_token } = (await tokenRes.json()) as { access_token: string };

      const userRes = await fetch('https://discord.com/api/users/@me', {
        headers: { Authorization: `Bearer ${access_token}` },
      });
      if (!userRes.ok) throw new Error(`users/@me ${userRes.status}`);
      return (await userRes.json()) as DiscordUser;
    } catch (error) {
      this.logger.warn(`Échec OAuth Discord : ${String(error)}`);
      throw new DiscordAuthError('discord_unreachable');
    }
  }
}
