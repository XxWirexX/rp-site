import { Inject, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { and, eq, inArray, isNull, ne, notExists, sql } from 'drizzle-orm';
import { characters, scenePosts, scenes, universeMembers, type Database } from '@kataru/db';
import type { DevResetResult } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';

/** Émis après un reset, pour que d'autres modules effacent leur part (notifications…). */
export const USER_RESET = 'dev.user-reset';
export type UserResetEvent = { userId: string };

/**
 * Remet un joueur dans l'état d'un nouveau venu, en gardant son compte.
 *
 * Exception assumée à la règle « un module ne touche que ses tables » : c'est
 * un outil jetable qui doit tout voir. Le jour où on le retire, rien d'autre
 * n'en dépend.
 *
 * Gardé : le compte (pseudo, mot de passe, Discord, sessions), le rôle dans
 * l'univers (sinon l'admin perdrait ses droits), et tout ce qui appartient à
 * l'univers (modèle de fiche, lieux).
 */
@Injectable()
export class DevService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly events: EventEmitter2,
  ) {}

  async resetUser(userId: string): Promise<DevResetResult> {
    const result = await this.db.transaction(async (tx) => {
      // 1. Mes posts (IC, HRP, dés), partout. On note les scènes touchées pour
      //    recalculer leur date de dernier post.
      const posts = await tx
        .delete(scenePosts)
        .where(eq(scenePosts.authorId, userId))
        .returning({ sceneId: scenePosts.sceneId });

      // 2. Les scènes que j'ai ouvertes et où personne d'autre n'a écrit.
      //    Une scène où d'autres ont joué reste : on ne casse pas leur RP.
      const deletedScenes = await tx
        .delete(scenes)
        .where(
          and(
            eq(scenes.createdBy, userId),
            notExists(
              tx
                .select({ one: sql`1` })
                .from(scenePosts)
                .where(and(eq(scenePosts.sceneId, scenes.id), ne(scenePosts.authorId, userId))),
            ),
          ),
        )
        .returning({ id: scenes.id });

      // 3. Mes persos. La base efface en cascade leurs participations aux
      //    scènes et les commentaires du staff sur leur fiche.
      const deletedCharacters = await tx
        .delete(characters)
        .where(eq(characters.ownerId, userId))
        .returning({ id: characters.id });

      // 4. Plus de perso actif dans le sélecteur.
      await tx
        .update(universeMembers)
        .set({ activeCharacterId: null })
        .where(eq(universeMembers.userId, userId));

      // 5. Les scènes des autres où j'avais écrit : leur « dernier post »
      //    redevient le dernier qui reste (hors HRP, comme dans PostsService).
      const deletedIds = new Set(deletedScenes.map((s) => s.id));
      const touched = [...new Set(posts.map((p) => p.sceneId))].filter((id) => !deletedIds.has(id));
      if (touched.length > 0) {
        await tx
          .update(scenes)
          .set({
            lastPostAt: sql`(select max(${scenePosts.createdAt}) from ${scenePosts}
              where ${scenePosts.sceneId} = ${scenes.id} and ${scenePosts.kind} <> 'ooc'
              and ${isNull(scenePosts.deletedAt)})`,
          })
          .where(inArray(scenes.id, touched));
      }

      return { characters: deletedCharacters.length, scenes: deletedScenes.length, posts: posts.length };
    });

    // Concept Nest : l'EventEmitter (déjà utilisé par les scènes). Le module
    // notifications pourra écouter cet événement avec @OnEvent(USER_RESET)
    // pour effacer mes notifications, sans que DevModule le connaisse.
    await this.events.emitAsync(USER_RESET, { userId } satisfies UserResetEvent);
    return result;
  }
}
