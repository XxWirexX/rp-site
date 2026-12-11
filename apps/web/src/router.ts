import { useCallback, useSyncExternalStore } from 'react';

/**
 * Les adresses de Kataru, sans bibliothèque : l'URL décrit où l'on est
 * (univers, onglet, lieu, scène, perso), et le bouton retour du navigateur marche.
 *
 *   /                                   → choisir un univers
 *   /u/:slug                            → accueil de l'univers
 *   /u/:slug/lieux[/:lieu[/scenes/:scene]]
 *   /u/:slug/hrp[/:salon]
 *   /u/:slug/wiki[/:page | /nouveau]
 *   /u/:slug/recherche/:texte
 *   /u/:slug/messages[/:conversation | /nouveau/:joueur]
 *   /u/:slug/persos[/nouveau | /:perso]  → mes persos
 *   /u/:slug/annuaire[/:perso]   /validation[/:perso]
 *   /u/:slug/staff  /reglages  /profil
 *
 * Deux sortes de navigation :
 * - « externe » (lien, notification, retour du navigateur) : la page est
 *   reconstruite depuis l'URL (le compteur `version` change, il sert de `key`) ;
 * - « interne » (`{ internal: true }`) : un panneau change d'état lui-même et
 *   met juste l'URL à jour, sans être reconstruit (il garde ses formulaires ouverts).
 */

export type Page = 'home' | 'world' | 'hrp' | 'messages' | 'wiki' | 'search' | 'guide' | 'mine' | 'all' | 'queue' | 'staff' | 'universe' | 'profile';

export type Route = {
  slug: string | null;
  page: Page;
  locationId?: string;
  sceneId?: string;
  characterId?: string;
  newCharacter?: boolean;
  channelId?: string;
  conversationId?: string;
  wikiPageId?: string;
  newWikiPage?: boolean;
  query?: string;
  /** Nouveau message, à ce joueur ('' : destinataire à choisir). */
  dmTo?: string;
};

const SEGMENTS: Record<Exclude<Page, 'home'>, string> = {
  world: 'lieux',
  hrp: 'hrp',
  messages: 'messages',
  wiki: 'wiki',
  search: 'recherche',
  guide: 'guide',
  mine: 'persos',
  all: 'annuaire',
  queue: 'validation',
  staff: 'staff',
  universe: 'reglages',
  profile: 'profil',
};
const PAGES = Object.fromEntries(Object.entries(SEGMENTS).map(([page, seg]) => [seg, page])) as Record<string, Page>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (s: string | undefined) => (s && UUID.test(s) ? s : undefined);

export function parseRoute(pathname: string): Route {
  const [u, slug, segment, a, b, c] = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (u !== 'u' || !slug) return { slug: null, page: 'home' };
  const page = segment ? PAGES[segment] : 'home';
  if (!page) return { slug, page: 'home' };
  if (page === 'world') return { slug, page, locationId: id(a), sceneId: b === 'scenes' ? id(c) : undefined };
  if (page === 'hrp') return { slug, page, channelId: id(a) };
  if (page === 'search') return { slug, page, query: a ?? '' };
  if (page === 'wiki') return a === 'nouveau' ? { slug, page, newWikiPage: true } : { slug, page, wikiPageId: id(a) };
  if (page === 'messages') return a === 'nouveau' ? { slug, page, dmTo: id(b) ?? '' } : { slug, page, conversationId: id(a) };
  if (page === 'mine' && a === 'nouveau') return { slug, page, newCharacter: true };
  if (page === 'mine' || page === 'all' || page === 'queue') return { slug, page, characterId: id(a) };
  return { slug, page };
}

export function routePath(r: Route): string {
  if (!r.slug) return '/';
  let path = `/u/${encodeURIComponent(r.slug)}`;
  if (r.page === 'home') return path;
  path += `/${SEGMENTS[r.page]}`;
  if (r.page === 'world' && r.locationId) {
    path += `/${r.locationId}`;
    if (r.sceneId) path += `/scenes/${r.sceneId}`;
  }
  if (r.page === 'hrp' && r.channelId) path += `/${r.channelId}`;
  if (r.page === 'search' && r.query) path += `/${encodeURIComponent(r.query)}`;
  if (r.page === 'wiki' && r.newWikiPage) path += '/nouveau';
  else if (r.page === 'wiki' && r.wikiPageId) path += `/${r.wikiPageId}`;
  if (r.page === 'messages' && r.dmTo !== undefined) path += r.dmTo ? `/nouveau/${r.dmTo}` : '/nouveau';
  else if (r.page === 'messages' && r.conversationId) path += `/${r.conversationId}`;
  if (r.page === 'mine' && r.newCharacter) path += '/nouveau';
  else if (r.characterId) path += `/${r.characterId}`;
  return path;
}

// ── Le petit magasin qui suit l'URL ─────────────────────────────────────────

let snapshot = { route: parseRoute(window.location.pathname), version: 0 };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

window.addEventListener('popstate', () => {
  snapshot = { route: parseRoute(window.location.pathname), version: snapshot.version + 1 };
  emit();
});

export function navigate(route: Route, opts: { replace?: boolean; internal?: boolean } = {}) {
  const path = routePath(route);
  if (path === window.location.pathname && opts.internal) return;
  if (opts.replace || path === window.location.pathname) window.history.replaceState(null, '', path);
  else window.history.pushState(null, '', path);
  snapshot = { route: parseRoute(path), version: opts.internal ? snapshot.version : snapshot.version + 1 };
  emit();
  if (!opts.internal) window.scrollTo(0, 0);
}

/**
 * La route courante, et `version`, qui change à chaque navigation externe.
 * `useSyncExternalStore` est le hook React prévu pour lire une source extérieure
 * (ici l'URL) sans décalage entre deux rendus.
 */
export function useRoute() {
  const current = useSyncExternalStore(
    useCallback((l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    }, []),
    () => snapshot,
  );
  return current;
}
