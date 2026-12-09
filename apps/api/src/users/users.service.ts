import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { oauthAccounts, users, type Database, type NewUser, type User } from '@kataru/db';
import type { Me, UpdateProfileInput } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import { uniqueViolation } from '../common/db-errors.js';

/**
 * Tout ce qui lit ou écrit la table `users` passe par ici. Les autres modules
 * (auth aujourd'hui, persos demain) n'y touchent pas directement : ils
 * demandent ce service par injection. C'est la règle « un module ne touche
 * pas aux tables d'un autre » de docs/STACK.md.
 */
@Injectable()
export class UsersService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  async findById(id: string): Promise<User | undefined> {
    return this.db.query.users.findFirst({ where: eq(users.id, id) });
  }

  async findByEmail(email: string): Promise<User | undefined> {
    return this.db.query.users.findFirst({ where: eq(users.email, email.toLowerCase()) });
  }

  /** Pseudo et nom affiché de plusieurs joueurs (pour afficher l'auteur d'un perso, d'un post…). */
  async publicProfiles(ids: string[]): Promise<Map<string, { id: string; username: string; displayName: string }>> {
    if (ids.length === 0) return new Map();
    const rows = await this.db
      .select({ id: users.id, username: users.username, displayName: users.displayName })
      .from(users)
      .where(inArray(users.id, [...new Set(ids)]));
    return new Map(rows.map((r) => [r.id, r]));
  }

  /** Le tout premier compte créé : il devient admin de l'univers tant qu'il n'y en a aucun. */
  async findOldestId(): Promise<string | undefined> {
    const [first] = await this.db.select({ id: users.id }).from(users).orderBy(asc(users.createdAt)).limit(1);
    return first?.id;
  }

  /** Crée un compte. Lève une 409 si l'email ou le pseudo est déjà pris. */
  async create(data: NewUser): Promise<User> {
    try {
      const [user] = await this.db.insert(users).values(data).returning();
      return user!;
    } catch (error) {
      throw this.toConflict(error) ?? error;
    }
  }

  /**
   * Trouve un pseudo libre à partir d'une base (utile pour Discord, où le
   * pseudo Discord peut déjà être pris chez nous) : wire, wire2, wire3…
   */
  async availableUsername(base: string): Promise<string> {
    const stripped = base.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28);
    const clean = stripped.length >= 3 ? stripped : 'joueur';
    const taken = await this.db
      .select({ username: users.username })
      .from(users)
      .where(sql`lower(${users.username}) like lower(${clean + '%'})`);
    const set = new Set(taken.map((u) => u.username.toLowerCase()));
    if (!set.has(clean.toLowerCase())) return clean;
    for (let i = 2; ; i++) {
      const candidate = `${clean}${i}`;
      if (!set.has(candidate.toLowerCase())) return candidate;
    }
  }

  async updateProfile(id: string, patch: UpdateProfileInput): Promise<Me> {
    if (Object.keys(patch).length > 0) {
      try {
        await this.db
          .update(users)
          .set({ ...patch, updatedAt: new Date() })
          .where(eq(users.id, id));
      } catch (error) {
        throw this.toConflict(error) ?? error;
      }
    }
    return this.getMe(id);
  }

  /** Le profil du joueur connecté, sans aucune donnée sensible. */
  async getMe(id: string): Promise<Me> {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('Compte introuvable');
    const linked = await this.db
      .select({ provider: oauthAccounts.provider })
      .from(oauthAccounts)
      .where(eq(oauthAccounts.userId, id));
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      timezone: user.timezone,
      hasPassword: user.passwordHash !== null,
      linkedProviders: linked.map((l) => l.provider),
      createdAt: user.createdAt.toISOString(),
    };
  }

  private toConflict(error: unknown): ConflictException | null {
    const constraint = uniqueViolation(error);
    if (!constraint) return null;
    if (constraint.includes('email')) return new ConflictException('Cet email est déjà utilisé');
    if (constraint.includes('username')) return new ConflictException('Ce pseudo est déjà pris');
    return new ConflictException('Ce compte existe déjà');
  }
}
