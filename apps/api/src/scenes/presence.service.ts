import { Injectable } from '@nestjs/common';
import type { LocationPresence, Viewer } from '@kataru/shared';

type Entry = { viewer: Viewer; locationId: string; open: boolean };

/**
 * Qui regarde quelle scène, en mémoire. Rempli par le gateway Socket.IO,
 * lu par le gateway (présence d'une scène) et par l'API (présence par lieu).
 *
 * En mémoire = valable tant qu'il n'y a qu'un seul conteneur API. Le jour où
 * on en lance plusieurs, on passera par Redis (adaptateur Socket.IO + stockage partagé).
 */
@Injectable()
export class PresenceService {
  /** sceneId → (socketId → entrée) */
  private readonly scenes = new Map<string, Map<string, Entry>>();

  add(sceneId: string, socketId: string, entry: Entry) {
    let sockets = this.scenes.get(sceneId);
    if (!sockets) this.scenes.set(sceneId, (sockets = new Map()));
    sockets.set(socketId, entry);
  }

  remove(sceneId: string, socketId: string) {
    const sockets = this.scenes.get(sceneId);
    sockets?.delete(socketId);
    if (sockets?.size === 0) this.scenes.delete(sceneId);
  }

  /** Les scènes où ce socket est présent (pour le nettoyer à la déconnexion). */
  scenesOf(socketId: string): string[] {
    return [...this.scenes].filter(([, s]) => s.has(socketId)).map(([id]) => id);
  }

  /** Les joueurs qui regardent la scène (un joueur avec deux onglets compte une fois). */
  viewers(sceneId: string): Viewer[] {
    return dedupe([...(this.scenes.get(sceneId)?.values() ?? [])].map((e) => e.viewer));
  }

  /**
   * Qui est présent dans chaque lieu. Les scènes privées ne comptent que pour
   * le staff : on ne révèle pas aux autres qui joue en privé.
   */
  byLocation(includePrivate: boolean): LocationPresence {
    const out: Record<string, Viewer[]> = {};
    for (const sockets of this.scenes.values()) {
      for (const e of sockets.values()) {
        if (!e.open && !includePrivate) continue;
        (out[e.locationId] ??= []).push(e.viewer);
      }
    }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, dedupe(v)]));
  }
}

function dedupe(list: Viewer[]): Viewer[] {
  return [...new Map(list.map((v) => [v.id, v])).values()];
}
