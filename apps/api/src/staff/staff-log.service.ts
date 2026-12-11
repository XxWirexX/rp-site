import { Inject, Injectable, Logger } from '@nestjs/common';
import { staffActions, type Database } from '@kataru/db';
import { hasRole } from '@kataru/shared';
import { DATABASE } from '../database/database.module.js';
import type { UniverseContext } from '../universes/universe-context.js';

export type StaffActionInput = {
  action: string;
  targetType: string;
  targetId?: string | null;
  targetLabel?: string | null;
  detail?: Record<string, unknown>;
};

/**
 * Écrit dans le journal du staff. Appelé par les services métier au moment
 * où un membre du staff agit (valider une fiche, supprimer le post d'un autre…).
 *
 * Il vit dans StaffLogModule, déclaré @Global : tous les modules peuvent
 * l'injecter sans l'importer (comme la base de données). Ça évite que chaque
 * module métier dépende de StaffModule, qui lui-même dépend d'eux.
 */
@Injectable()
export class StaffLogService {
  private readonly logger = new Logger(StaffLogService.name);

  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Enregistre l'action. Une erreur d'écriture est journalisée mais ne fait jamais échouer l'action elle-même. */
  async record(ctx: UniverseContext, input: StaffActionInput): Promise<void> {
    try {
      await this.db.insert(staffActions).values({
        universeId: ctx.universe.id,
        actorId: ctx.member.userId,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId ?? null,
        targetLabel: input.targetLabel ?? null,
        detail: input.detail ?? {},
      });
    } catch (e) {
      this.logger.error(e);
    }
  }

  /** Comme record, mais seulement si l'auteur est du staff (ex. une suppression de post peut venir de son auteur). */
  async recordIfStaff(ctx: UniverseContext, input: StaffActionInput): Promise<void> {
    if (hasRole(ctx.member.role, 'mj')) await this.record(ctx, input);
  }
}
