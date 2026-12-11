import type { ClientToServerEvents, ServerToClientEvents } from '@kataru/shared';
import { io, type Socket } from 'socket.io-client';

export type KataruSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: KataruSocket | null = null;
/** Les scènes regardées en ce moment : on les rejoint à nouveau après une reconnexion. */
const watched = new Set<string>();

/**
 * Une seule connexion Socket.IO pour toute l'appli, ouverte dès la connexion
 * du joueur (elle porte aussi ses notifications). Même origine que la page : le cookie de session part avec
 * la requête d'ouverture, c'est lui qui authentifie la connexion.
 */
export function getSocket(): KataruSocket {
  if (!socket) {
    socket = io({ path: '/socket.io', withCredentials: true });
    socket.on('connect', () => {
      for (const sceneId of watched) socket!.emit('scene:join', { sceneId }, () => {});
    });
  }
  return socket;
}

export function watchScene(sceneId: string) {
  watched.add(sceneId);
  const s = getSocket();
  if (s.connected) s.emit('scene:join', { sceneId }, () => {});
}

export function unwatchScene(sceneId: string) {
  watched.delete(sceneId);
  socket?.emit('scene:leave', { sceneId });
}

/** Est-ce que j'ai cette scène sous les yeux en ce moment ? */
export function isWatching(sceneId: string) {
  return watched.has(sceneId);
}
