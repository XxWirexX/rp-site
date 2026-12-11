import type { MarkReadInput, Notification, NotificationPage } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getSocket, isWatching } from '../realtime/socket';
import { fetchNotifications, markRead } from './api';

/**
 * Mes notifications, tenues à jour en direct : chaque `notification:new`
 * reçue par Socket.IO recharge la liste (et la file « à répondre »).
 * Si la notification concerne une scène que je regarde déjà, elle est lue d'office.
 * Le compteur s'affiche aussi dans le titre de l'onglet du navigateur.
 */
export function useNotifications() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['notifications'], queryFn: fetchNotifications });
  const read = useMutation({
    mutationFn: markRead,
    onSuccess: (page) => queryClient.setQueryData<NotificationPage>(['notifications'], page),
  });
  const { mutate } = read;

  useEffect(() => {
    const socket = getSocket();
    const onNew = (n: Notification) => {
      if (n.scene && isWatching(n.scene.id)) mutate({ sceneId: n.scene.id });
      else void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['scenes', 'to-reply'] });
      if (n.kind === 'review') void queryClient.invalidateQueries({ queryKey: ['characters'] });
      if (n.kind === 'report') void queryClient.invalidateQueries({ queryKey: ['staff', 'reports'] });
      if (n.kind === 'suspension') void queryClient.invalidateQueries({ queryKey: ['universe'] });
    };
    // Après une coupure réseau, on a pu en rater : on recharge.
    const onConnect = () => void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    socket.on('notification:new', onNew);
    socket.on('connect', onConnect);
    return () => {
      socket.off('notification:new', onNew);
      socket.off('connect', onConnect);
    };
  }, [queryClient, mutate]);

  const unread = query.data?.unread ?? 0;
  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) Kataru` : 'Kataru';
  }, [unread]);

  return { page: query.data, unread, markRead: (input: MarkReadInput) => read.mutate(input) };
}
