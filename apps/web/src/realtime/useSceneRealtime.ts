import { forViewer, type Post, type PostPage, type Viewer } from '@kataru/shared';
import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { upsertPost } from '../scenes/posts-cache';
import { getSocket, unwatchScene, watchScene } from './socket';

export type Typist = { user: Viewer; characterName: string | null; channel: 'story' | 'ooc'; until: number };

/** Combien de temps on affiche « en train d'écrire » sans nouveau signal. */
const TYPING_TTL = 6000;

/**
 * Branche une scène affichée sur le temps réel :
 * - les posts des autres arrivent directement dans le cache de React Query ;
 * - `viewers` : qui regarde la scène ; `typists` : qui est en train d'écrire.
 * À la reconnexion (réseau coupé, téléphone en veille), on recharge le fil
 * pour récupérer ce qui a été posté entre-temps.
 */
export function useSceneRealtime(sceneId: string, meId: string, isStaff: boolean) {
  const queryClient = useQueryClient();
  const [viewers, setViewers] = useState<Viewer[]>([]);
  const [typists, setTypists] = useState<Typist[]>([]);
  const [connected, setConnected] = useState(() => getSocket().connected);

  useEffect(() => {
    const socket = getSocket();
    watchScene(sceneId);
    let wasDisconnected = false;

    const onPost = (post: Post) => {
      if (post.sceneId !== sceneId) return;
      const key = ['posts', sceneId, post.kind === 'ooc' ? 'ooc' : 'story'];
      queryClient.setQueryData(key, (d: InfiniteData<PostPage, string | undefined> | undefined) => upsertPost(d, forViewer(post, meId, isStaff)));
      // Son post est arrivé : il n'écrit plus.
      setTypists((t) => t.filter((x) => x.user.id !== post.author?.id));
    };
    const onPresence = (p: { sceneId: string; viewers: Viewer[] }) => {
      if (p.sceneId === sceneId) setViewers(p.viewers);
    };
    const onTyping = (p: { sceneId: string; channel: 'story' | 'ooc'; user: Viewer; characterName: string | null }) => {
      if (p.sceneId !== sceneId || p.user.id === meId) return;
      setTypists((t) => [...t.filter((x) => x.user.id !== p.user.id), { ...p, until: Date.now() + TYPING_TTL }]);
    };
    const onUpdated = (p: { sceneId: string }) => {
      if (p.sceneId === sceneId) void queryClient.invalidateQueries({ queryKey: ['scene', sceneId] });
    };
    const onConnect = () => {
      setConnected(true);
      if (wasDisconnected) void queryClient.invalidateQueries({ queryKey: ['posts', sceneId] });
    };
    const onDisconnect = () => {
      wasDisconnected = true;
      setConnected(false);
      setViewers([]);
    };

    socket.on('post:upsert', onPost);
    socket.on('scene:presence', onPresence);
    socket.on('scene:typing', onTyping);
    socket.on('scene:updated', onUpdated);
    socket.on('scene:kicked', onUpdated);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    const timer = setInterval(() => setTypists((t) => (t.some((x) => x.until < Date.now()) ? t.filter((x) => x.until >= Date.now()) : t)), 1000);

    return () => {
      unwatchScene(sceneId);
      socket.off('post:upsert', onPost);
      socket.off('scene:presence', onPresence);
      socket.off('scene:typing', onTyping);
      socket.off('scene:updated', onUpdated);
      socket.off('scene:kicked', onUpdated);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      clearInterval(timer);
    };
  }, [sceneId, meId, isStaff, queryClient]);

  return { viewers, typists, connected };
}

/** Prévenir les autres que j'écris, au plus une fois toutes les 3 secondes. */
let lastTyping = 0;
export function signalTyping(sceneId: string, channel: 'story' | 'ooc', characterId: string | null) {
  const now = Date.now();
  if (now - lastTyping < 3000) return;
  lastTyping = now;
  getSocket().emit('scene:typing', { sceneId, channel, characterId });
}
