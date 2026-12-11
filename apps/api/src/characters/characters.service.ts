import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, ilike, inArray, ne } from 'drizzle-orm';
import { characterComments, characters, type CharacterRow, type Database } from '@kataru/db';
import {
  buildSheetSchema,
  hasRole,
  isEditableDraft,
  publicSheet,
  type Character,
  type CharacterBrief,
  type CharacterStatus,
  type SheetTemplate,
  type SheetValues,
} from '@kataru/shared';
import { z } from 'zod';
import { contains } from '../common/like.js';
import { DATABASE } from '../database/database.module.js';
import { StaffLogService } from '../staff/staff-log.service.js';
import { UsersService } from '../users/users.service.js';
import type { UniverseContext } from '../universes/universe-context.js';
import { UniversesService } from '../universes/universes.service.js';
import type { CreateCharacterBody, UpdateCharacterBody } from './characters.controller.js';

/** Statuts qui comptent dans le quota de persos d'un joueur. */
const ALIVE: CharacterStatus[] = ['active', 'paused'];

/**
 * Les persos et leur fiche. Le cycle de candidature (soumettre, valider…)
 * est dans RecruitmentService, qui s'appuie sur ce service.
 */
@Injectable()
export class CharactersService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly staffLog: StaffLogService,
    private readonly users: UsersService,
    private readonly universes: UniversesService,
  ) {}

  /** L'annuaire : les persos validés de l'univers, sauf les archivés. */
  async list(ctx: UniverseContext): Promise<Character[]> {
    const rows = await this.db.query.characters.findMany({
      where: and(
        eq(characters.universeId, ctx.universe.id),
        eq(characters.reviewStatus, 'approved'),
        ne(characters.status, 'archived'),
      ),
      orderBy: asc(characters.name),
    });
    return this.toDtos(ctx, rows);
  }

  /** Recherche dans l'annuaire : persos validés (hors archivés) dont le nom contient `q`. */
  async search(ctx: UniverseContext, q: string, limit = 10): Promise<Character[]> {
    const rows = await this.db.query.characters.findMany({
      where: and(
        eq(characters.universeId, ctx.universe.id),
        eq(characters.reviewStatus, 'approved'),
        ne(characters.status, 'archived'),
        ilike(characters.name, contains(q)),
      ),
      orderBy: asc(characters.name),
      limit,
    });
    return this.toDtos(ctx, rows);
  }

  /** Mes persos, brouillons et archivés compris. */
  async listMine(ctx: UniverseContext): Promise<Character[]> {
    const rows = await this.db.query.characters.findMany({
      where: and(eq(characters.universeId, ctx.universe.id), eq(characters.ownerId, ctx.member.userId)),
      orderBy: asc(characters.createdAt),
    });
    return this.toDtos(ctx, rows);
  }

  async get(ctx: UniverseContext, id: string): Promise<Character> {
    const row = await this.find(ctx, id);
    // Une candidature non validée n'est visible que de son joueur et du staff.
    if (row.reviewStatus !== 'approved' && !this.canEdit(ctx, row)) throw new NotFoundException('Perso introuvable');
    const [dto] = await this.toDtos(ctx, [row]);
    return dto!;
  }

  /** Crée un perso en brouillon : la fiche peut être incomplète jusqu'à la soumission. */
  async create(ctx: UniverseContext, body: CreateCharacterBody): Promise<Character> {
    await this.checkQuota(ctx);
    const sheet = this.validateSheet(this.universes.template(ctx.universe), body.sheet, false);
    const [row] = await this.db
      .insert(characters)
      .values({
        universeId: ctx.universe.id,
        ownerId: ctx.member.userId,
        name: body.name,
        avatarUrl: body.avatarUrl ?? null,
        color: body.color ?? null,
        sheet,
      })
      .returning();
    return this.get(ctx, row!.id);
  }

  /**
   * Modifier un perso. Ce qui arrive à la fiche dépend de qui modifie et d'où
   * en est la candidature :
   * - brouillon (ou modifs demandées) : enregistré tel quel, même incomplet ;
   * - soumise : bloquée pour le joueur, il doit d'abord retirer sa candidature ;
   * - validée : le joueur *propose* une nouvelle fiche (pendingSheet), que le staff valide ;
   * - refusée : plus modifiable par le joueur.
   * Le staff, lui, modifie toujours la fiche directement.
   * Nom, avatar et couleur changent directement dans tous les cas.
   */
  async update(ctx: UniverseContext, id: string, body: UpdateCharacterBody): Promise<Character> {
    const current = await this.find(ctx, id);
    if (!this.canEdit(ctx, current)) throw new ForbiddenException('Ce perso ne t’appartient pas');
    const isStaff = this.isStaff(ctx);

    if (body.status && body.status !== current.status) {
      if (current.reviewStatus !== 'approved') {
        throw new BadRequestException('Le statut ne change qu’une fois le perso validé');
      }
      // La mort (et la résurrection) se décide côté staff.
      if ((body.status === 'dead' || current.status === 'dead') && !isStaff) {
        throw new ForbiddenException('Seul le staff peut déclarer un perso mort ou le ramener');
      }
      if (ALIVE.includes(body.status) && !ALIVE.includes(current.status)) {
        await this.checkQuota(ctx, current.ownerId);
      }
    }

    const template = this.universes.template(ctx.universe);
    let sheet: SheetValues | undefined;
    let pendingSheet: SheetValues | null | undefined;
    let proposed = false;

    if (body.sheet !== undefined) {
      const draft = isEditableDraft(current.reviewStatus);
      if (isStaff || draft) {
        sheet = this.validateSheet(template, body.sheet, !draft);
      } else if (current.reviewStatus === 'submitted') {
        throw new ConflictException('Ta candidature est en cours de validation : retire-la pour modifier la fiche');
      } else if (current.reviewStatus === 'rejected') {
        throw new ConflictException('Ce perso a été refusé, sa fiche ne peut plus être modifiée');
      } else {
        // Perso validé : la proposition attend le staff. Identique à la fiche
        // en vigueur, elle annule simplement une proposition précédente.
        const proposal = this.validateSheet(template, body.sheet, true);
        proposed = !sameSheet(proposal, current.sheet);
        pendingSheet = proposed ? proposal : null;
      }
    }

    await this.db.transaction(async (tx) => {
      await tx
        .update(characters)
        .set({
          name: body.name,
          avatarUrl: body.avatarUrl,
          color: body.color,
          status: body.status,
          sheet,
          pendingSheet,
          submittedAt: proposed ? new Date() : undefined,
          updatedAt: new Date(),
        })
        .where(eq(characters.id, id));
      if (proposed) {
        await tx.insert(characterComments).values({ characterId: id, authorId: ctx.member.userId, kind: 'changes_submitted' });
      }
    });

    // Mort, résurrection… décidées par le staff sur le perso d'un autre : au journal.
    if (body.status && body.status !== current.status && current.ownerId !== ctx.member.userId) {
      await this.staffLog.record(ctx, { action: 'character.status', targetType: 'character', targetId: id, targetLabel: current.name, detail: { from: current.status, to: body.status } });
    }
    // Un perso qui n'est plus actif ne peut plus être le perso sélectionné.
    if (body.status && body.status !== 'active') {
      await this.clearActiveIfSelected(ctx, current);
    }
    return this.get(ctx, id);
  }

  /** Supprimer un brouillon ou un perso refusé (un perso validé s'archive, il ne se supprime pas). */
  async remove(ctx: UniverseContext, id: string): Promise<void> {
    const current = await this.find(ctx, id);
    if (!this.canEdit(ctx, current)) throw new ForbiddenException('Ce perso ne t’appartient pas');
    if (current.reviewStatus === 'approved' || current.reviewStatus === 'submitted') {
      throw new ConflictException(
        current.reviewStatus === 'approved'
          ? 'Un perso validé ne se supprime pas : archive-le'
          : 'Retire d’abord ta candidature',
      );
    }
    await this.db.delete(characters).where(eq(characters.id, id));
  }

  /** Le sélecteur : choisir le perso sous lequel j'écris (null pour aucun). */
  async select(ctx: UniverseContext, characterId: string | null): Promise<void> {
    if (characterId) {
      const c = await this.find(ctx, characterId);
      if (c.ownerId !== ctx.member.userId) throw new ForbiddenException('Ce perso ne t’appartient pas');
      if (c.reviewStatus !== 'approved') throw new BadRequestException('Ce perso n’est pas encore validé');
      if (c.status !== 'active') throw new BadRequestException('Seul un perso actif peut être sélectionné');
    }
    await this.universes.setActiveCharacter(ctx.universe.id, ctx.member.userId, characterId);
  }

  // ── Utilisé aussi par RecruitmentService ───────────────────────────────────

  isStaff(ctx: UniverseContext): boolean {
    return hasRole(ctx.member.role, 'mj');
  }

  /** Le joueur du perso et le staff : ils voient tout et peuvent modifier. */
  canEdit(ctx: UniverseContext, row: CharacterRow): boolean {
    return this.isStaff(ctx) || row.ownerId === ctx.member.userId;
  }

  async find(ctx: UniverseContext, id: string): Promise<CharacterRow> {
    const row = await this.db.query.characters.findFirst({
      where: and(eq(characters.id, id), eq(characters.universeId, ctx.universe.id)),
    });
    if (!row) throw new NotFoundException('Perso introuvable');
    return row;
  }

  /**
   * Valide les valeurs d'une fiche avec le modèle de l'univers.
   * `requireAll: false` pour un brouillon (champs obligatoires encore vides).
   */
  validateSheet(template: SheetTemplate, input: Record<string, unknown>, requireAll: boolean): SheetValues {
    const result = buildSheetSchema(template, { requireAll }).safeParse(input);
    if (!result.success) {
      // Même forme d'erreur que le ZodValidationPipe, préfixée par « sheet. »
      const { fieldErrors } = z.flattenError(result.error);
      throw new BadRequestException({
        message: 'Fiche invalide',
        errors: {
          formErrors: [],
          fieldErrors: Object.fromEntries(Object.entries(fieldErrors).map(([k, v]) => [`sheet.${k}`, v])),
        },
      });
    }
    return result.data;
  }

  async toDtos(ctx: UniverseContext, rows: CharacterRow[]): Promise<Character[]> {
    const template = this.universes.template(ctx.universe);
    const owners = await this.users.publicProfiles(rows.map((r) => r.ownerId));
    return rows.map((r) => {
      const canEdit = this.canEdit(ctx, r);
      return {
        id: r.id,
        universeId: r.universeId,
        owner: owners.get(r.ownerId) ?? { id: r.ownerId, username: '?', displayName: 'Compte supprimé' },
        name: r.name,
        avatarUrl: r.avatarUrl,
        color: r.color,
        status: r.status,
        reviewStatus: r.reviewStatus,
        sheet: canEdit ? r.sheet : publicSheet(template, r.sheet),
        canEdit,
        pendingSheet: canEdit ? r.pendingSheet : null,
        submittedAt: r.submittedAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });
  }

  // ── Utilisé par les scènes ─────────────────────────────────────────────────

  /**
   * Un perso avec lequel ce joueur peut écrire maintenant : le sien, validé et actif.
   * (Le staff passe aussi par ici : poster en narrateur/PNJ viendra avec le module staff.)
   */
  async findPlayable(ctx: UniverseContext, id: string): Promise<CharacterRow> {
    const c = await this.find(ctx, id);
    if (c.ownerId !== ctx.member.userId) throw new ForbiddenException('Ce perso ne t’appartient pas');
    if (c.reviewStatus !== 'approved') throw new BadRequestException(`${c.name} n’est pas encore validé`);
    if (c.status !== 'active') throw new BadRequestException(`${c.name} n’est pas actif`);
    return c;
  }

  /** Un perso validé et actif de n'importe quel joueur (pour l'inviter dans une scène). */
  async findInvitable(ctx: UniverseContext, id: string): Promise<CharacterRow> {
    const c = await this.find(ctx, id);
    if (c.reviewStatus !== 'approved' || c.status !== 'active') {
      throw new BadRequestException(`${c.name} ne peut pas être invité (perso non validé ou inactif)`);
    }
    return c;
  }

  /** Noms des persos vivants (actifs ou en pause) de chaque joueur. */
  async namesByOwner(universeId: string): Promise<Map<string, string[]>> {
    const rows = await this.db
      .select({ ownerId: characters.ownerId, name: characters.name })
      .from(characters)
      .where(and(eq(characters.universeId, universeId), inArray(characters.status, ALIVE), ne(characters.reviewStatus, 'rejected')))
      .orderBy(asc(characters.name));
    const map = new Map<string, string[]>();
    for (const r of rows) map.set(r.ownerId, [...(map.get(r.ownerId) ?? []), r.name]);
    return map;
  }

  /** Les persos qu'on peut mentionner (@Nom) : validés et actifs. */
  async mentionable(universeId: string): Promise<Array<{ id: string; name: string; ownerId: string }>> {
    return this.db
      .select({ id: characters.id, name: characters.name, ownerId: characters.ownerId })
      .from(characters)
      .where(and(eq(characters.universeId, universeId), eq(characters.reviewStatus, 'approved'), eq(characters.status, 'active')));
  }

  /** Nom, avatar et couleur de plusieurs persos, pour les afficher dans une scène. */
  async briefs(universeId: string, ids: string[]): Promise<Map<string, CharacterBrief>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const rows = await this.db
      .select({
        id: characters.id,
        name: characters.name,
        avatarUrl: characters.avatarUrl,
        color: characters.color,
        ownerId: characters.ownerId,
      })
      .from(characters)
      .where(and(eq(characters.universeId, universeId), inArray(characters.id, unique)));
    return new Map(rows.map((r) => [r.id, r]));
  }

  // ── Interne ────────────────────────────────────────────────────────────────

  /** Le quota compte les persos vivants (actifs ou en pause), brouillons compris, sauf les refusés. */
  private async checkQuota(ctx: UniverseContext, ownerId = ctx.member.userId) {
    const [result] = await this.db
      .select({ n: count() })
      .from(characters)
      .where(
        and(
          eq(characters.universeId, ctx.universe.id),
          eq(characters.ownerId, ownerId),
          inArray(characters.status, ALIVE),
          ne(characters.reviewStatus, 'rejected'),
        ),
      );
    const max = ctx.universe.maxCharactersPerUser;
    if ((result?.n ?? 0) >= max) {
      throw new ConflictException(`Limite atteinte : ${max} perso${max > 1 ? 's' : ''} par joueur (brouillons compris)`);
    }
  }

  private async clearActiveIfSelected(ctx: UniverseContext, c: CharacterRow) {
    const owner = await this.universes.getMember(ctx.universe.id, c.ownerId);
    if (owner?.activeCharacterId === c.id) {
      await this.universes.setActiveCharacter(ctx.universe.id, c.ownerId, null);
    }
  }
}

function sameSheet(a: SheetValues, b: SheetValues): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}
