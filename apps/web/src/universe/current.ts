import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { setRequestUniverse } from '../auth/api';

const KEY = 'kataru:universe';
/** Les requêtes qui ne dépendent pas de l'univers : on les garde quand on en change. */
const GLOBAL_QUERIES = new Set(['me', 'health', 'universes']);

/**
 * L'univers dans lequel je joue, retenu par le navigateur. Le changer :
 * - met à jour l'en-tête envoyé avec chaque requête ;
 * - vide le cache de tout ce qui appartient à l'univers précédent (persos,
 *   lieux, scènes, notifications), pour ne jamais les mélanger.
 */
export function useCurrentUniverse() {
  const queryClient = useQueryClient();
  const [slug, setSlug] = useState<string | null>(() => {
    const saved = localStorage.getItem(KEY);
    setRequestUniverse(saved);
    return saved;
  });

  const choose = useCallback(
    (next: string | null) => {
      if (next) localStorage.setItem(KEY, next);
      else localStorage.removeItem(KEY);
      setRequestUniverse(next);
      queryClient.removeQueries({ predicate: (q) => !GLOBAL_QUERIES.has(String(q.queryKey[0])) });
      setSlug(next);
    },
    [queryClient],
  );

  return { slug, choose };
}
