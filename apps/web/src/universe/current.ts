import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { setRequestUniverse } from '../auth/api';
import { navigate, useRoute } from '../router';

const KEY = 'kataru:universe';
/** Les requêtes qui ne dépendent pas de l'univers : on les garde quand on en change. */
const GLOBAL_QUERIES = new Set(['me', 'health', 'universes']);

/**
 * L'univers dans lequel je joue : celui de l'URL (/u/:slug/…). Le dernier
 * visité est retenu par le navigateur : arriver sur « / » y renvoie.
 * Changer d'univers :
 * - met à jour l'en-tête envoyé avec chaque requête ;
 * - vide le cache de tout ce qui appartient à l'univers précédent (persos,
 *   lieux, scènes, notifications), pour ne jamais les mélanger.
 */
export function useCurrentUniverse() {
  const queryClient = useQueryClient();
  const { route } = useRoute();
  const slug = route.slug;
  const previous = useRef<string | null | undefined>(undefined);

  // Fait pendant le rendu, avant que le Shell du nouvel univers ne lance ses requêtes.
  if (previous.current !== slug) {
    if (previous.current !== undefined) {
      queryClient.removeQueries({ predicate: (q) => !GLOBAL_QUERIES.has(String(q.queryKey[0])) });
    }
    setRequestUniverse(slug);
    previous.current = slug;
  }

  useEffect(() => {
    if (slug) localStorage.setItem(KEY, slug);
    else if (window.location.pathname === '/' && localStorage.getItem(KEY)) {
      // Première visite sur « / » : on reprend le dernier univers.
      navigate({ slug: localStorage.getItem(KEY), page: 'home' }, { replace: true });
    }
  }, [slug]);

  const choose = useCallback((next: string | null) => {
    if (next) localStorage.setItem(KEY, next);
    else localStorage.removeItem(KEY);
    navigate({ slug: next, page: 'home' });
  }, []);

  return { slug, choose };
}
