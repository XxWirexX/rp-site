import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, isNotNull, or } from 'drizzle-orm';
import { characterComments, characters, type Database } from '@kataru/db';
import {
  hasRole,
  isEditableDraft,
  type Character,
  type CharacterComment,
  type ReviewDecisionInput,
} from '@kataru/shared';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DATABASE } from '../database/database.module.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';
import { CharacterEvents, type CharacterReviewedEvent } from './character-events.js';
import { CharactersService } from './characters.service.js';

/**
 * Le recrutement : soumettre une fiche, la file du staff, les décisions et le
 * fil de commentaires d'une candidature.
 *
 * Concept Nest : un module peut déclarer plusieurs providers. RecruitmentService
 * vit dans CharactersModule (il travaille sur les mêmes tables) et reçoit
 * CharactersService par injection, comme n'importe quelle dépendance.
 */
@Injectable()
export class RecruitmentService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly staffLog: StaffLogService,
    private readonly characters: CharactersService,
    private readonly universes: UniversesService,
    private readonly users: UsersService,
    private readonly events: EventEmitter2,
  ) {}

  private announce(ctx: UniverseContext, row: { id: string; ownerId: string; name: string }, outcome: string) {
    if (outcome !== 'comment') {
      void this.staffLog.record(ctx, { action: 'character.review', targetType: 'character', targetId: row.id, targetLabel: row.name, detail: { outcome } });
    }
    const event: CharacterReviewedEvent = {
      universeId: ctx.universe.id,
      characterId: row.id,
      ownerId: row.ownerId,
      actorId: ctx.member.userId,
      outcome,
    };
    this.events.emit(CharacterEvents.reviewed, event);
  }

  /** Le joueur envoie sa fiche au staff. Elle doit alors être complète. */
  async submit(ctx: UniverseContext, id: string, message?: string): Promise<Character> {
    const row = await this.characters.find(ctx, id);
    if (row.ownerId !== ctx.member.userId) throw new ForbiddenException('Ce perso ne t’appartient pas');
    if (!isEditableDraft(row.reviewStatus)) throw new ConflictException('Cette fiche n’est pas un brouillon');
    // Revalide la fiche enregistrée, cette fois avec les champs obligatoires.
    this.characters.validateSheet(this.universes.template(ctx.universe), row.sheet, true);

    await this.db.transaction(async (tx) => {
      await tx
        .update(characters)
        .set({ reviewStatus: 'submitted', submittedAt: new Date(), updatedAt: new Date() })
        .where(eq(characters.id, id));
      await tx.insert(characterComments).values({
        characterId: id,
        authorId: ctx.member.userId,
        kind: 'submitted',
        body: message || null,
      });
    });
    return this.characters.get(ctx, id);
  }

  /** Le joueur reprend sa candidature pour la modifier (elle repasse en brouillon). */
  async withdraw(ctx: UniverseContext, id: string): Promise<Character> {
    const row = await this.characters.find(ctx, id);
    if (row.ownerId !== ctx.member.userId) throw new ForbiddenException('Ce perso ne t’appartient pas');
    if (row.reviewStatus !== 'submitted') throw new ConflictException('Cette candidature n’est pas en attente');
    await this.db.transaction(async (tx) => {
      await tx.update(characters).set({ reviewStatus: 'draft', updatedAt: new Date() }).where(eq(characters.id, id));
      await tx.insert(characterComments).values({ characterId: id, authorId: ctx.member.userId, kind: 'withdrawn' });
    });
    return this.characters.get(ctx, id);
  }

  /** La file du staff : candidatures soumises et modifications proposées, les plus anciennes d'abord. */
  async queue(ctx: UniverseContext): Promise<Character[]> {
    const rows = await this.db.query.characters.findMany({
      where: and(
        eq(characters.universeId, ctx.universe.id),
        or(eq(characters.reviewStatus, 'submitted'), isNotNull(characters.pendingSheet)),
      ),
      orderBy: asc(characters.submittedAt),
    });
    return this.characters.toDtos(ctx, rows);
  }

  /** Décision du staff sur une candidature, ou sur des modifications proposées. */
  async review(ctx: UniverseContext, id: string, { decision, comment }: ReviewDecisionInput): Promise<Character> {
    const row = await this.characters.find(ctx, id);
    if (decision !== 'approve' && !comment) {
      throw new BadRequestException('Explique ta décision au joueur dans un commentaire');
    }
    const now = new Date();

    if (row.reviewStatus === 'submitted') {
      const reviewStatus = ({ approve: 'approved', request_changes: 'changes_requested', reject: 'rejected' } as const)[decision];
      await this.db.transaction(async (tx) => {
        await tx.update(characters).set({ reviewStatus, updatedAt: now }).where(eq(characters.id, id));
        await tx.insert(characterComments).values({ characterId: id, authorId: ctx.member.userId, kind: reviewStatus, body: comment || null });
      });
      // Premier perso validé du joueur : il devient son perso actif.
      if (reviewStatus === 'approved' && row.status === 'active') {
        const owner = await this.universes.getMember(ctx.universe.id, row.ownerId);
        if (owner && !owner.activeCharacterId) await this.universes.setActiveCharacter(ctx.universe.id, row.ownerId, id);
      }
      this.announce(ctx, row, reviewStatus);
      return this.characters.get(ctx, id);
    }

    if (row.reviewStatus === 'approved' && row.pendingSheet) {
      // Sur des modifications, « demander des changements » revient à les refuser
      // avec un commentaire : le joueur peut en proposer d'autres.
      const accepted = decision === 'approve';
      await this.db.transaction(async (tx) => {
        await tx
          .update(characters)
          .set({ sheet: accepted ? row.pendingSheet! : undefined, pendingSheet: null, updatedAt: now })
          .where(eq(characters.id, id));
        await tx.insert(characterComments).values({
          characterId: id,
          authorId: ctx.member.userId,
          kind: accepted ? 'changes_approved' : 'changes_rejected',
          body: comment || null,
        });
      });
      this.announce(ctx, row, accepted ? 'changes_approved' : 'changes_rejected');
      return this.characters.get(ctx, id);
    }

    throw new ConflictException('Rien à valider sur ce perso');
  }

  /** Le fil d'une candidature (joueur du perso et staff uniquement). */
  async comments(ctx: UniverseContext, id: string): Promise<CharacterComment[]> {
    const row = await this.characters.find(ctx, id);
    if (!this.characters.canEdit(ctx, row)) throw new NotFoundException('Perso introuvable');
    const rows = await this.db.query.characterComments.findMany({
      where: eq(characterComments.characterId, id),
      orderBy: asc(characterComments.createdAt),
    });
    const authorIds = rows.flatMap((r) => (r.authorId ? [r.authorId] : []));
    const [authors, roles] = await Promise.all([
      this.users.publicProfiles(authorIds),
      this.universes.roles(ctx.universe.id, authorIds),
    ]);
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      body: r.body,
      author: r.authorId ? (authors.get(r.authorId) ?? null) : null,
      byStaff: r.authorId ? hasRole(roles.get(r.authorId) ?? 'player', 'mj') : false,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async addComment(ctx: UniverseContext, id: string, body: string): Promise<CharacterComment[]> {
    const row = await this.characters.find(ctx, id);
    if (!this.characters.canEdit(ctx, row)) throw new NotFoundException('Perso introuvable');
    await this.db.insert(characterComments).values({ characterId: id, authorId: ctx.member.userId, kind: 'comment', body });
    // Un commentaire du staff sur la fiche de quelqu'un d'autre : on prévient le joueur.
    if (row.ownerId !== ctx.member.userId) this.announce(ctx, row, 'comment');
    return this.comments(ctx, id);
  }
}
