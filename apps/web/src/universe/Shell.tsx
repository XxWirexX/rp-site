import { formatUntil, hasRole, type Me } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { navigate, useRoute, type Page, type Route } from '../router';
import { ApiError } from '../auth/api';
import { ProfilePanel } from '../auth/ProfilePanel';
import { DevZone } from '../dev/DevZone';
import { CharacterSelector } from '../characters/CharacterSelector';
import { CharactersPanel, type Mode as CharacterMode } from '../characters/CharactersPanel';
import { HomePanel, type Go } from '../home/HomePanel';
import { useNotifications } from '../notifications/useNotifications';
import { WorldPanel } from '../scenes/WorldPanel';
import { fetchChannels, fetchConversations } from '../community/api';
import { HrpPanel, useHrpRealtime } from '../community/HrpPanel';
import { MessagesPanel, useDmRealtime } from '../community/MessagesPanel';
import { WikiPanel } from '../wiki/WikiPanel';
import { SearchPanel } from '../search/SearchPanel';
import { GuidePanel } from '../guide/GuidePanel';
import { fetchReports } from '../staff/api';
import { StaffPanel } from '../staff/StaffPanel';
import { fetchMyCharacters, fetchReviewQueue, fetchUniverse, joinUniverse } from './api';
import { BottomNav, SideNav, type NavItem, type NavSection } from './Nav';
import { TemplateEditor } from './TemplateEditor';
import { UniverseSettings } from './UniverseSettings';

type Tab = Page;

/** L'application une fois connecté : barre du haut avec le sélecteur de perso, puis les onglets. */
export function Shell({ me, onSwitch }: { me: Me; onSwitch: () => void }) {
  const universe = useQuery({ queryKey: ['universe'], queryFn: fetchUniverse });
  const mine = useQuery({ queryKey: ['characters', 'mine'], queryFn: fetchMyCharacters });
  // L'onglet et ce qu'il montre viennent de l'URL (voir router.ts). `version` change
  // à chaque navigation externe : en `key`, il reconstruit le panneau depuis l'URL.
  const { route, version } = useRoute();
  const tab = route.page;
  const slug = route.slug!;
  const to = (r: Omit<Route, 'slug'>, opts?: { internal?: boolean }) => navigate({ slug, ...r }, opts);
  const notifications = useNotifications();
  const isStaff = universe.data ? hasRole(universe.data.myRole, 'mj') : false;
  // Le compteur de l'onglet Validation (staff seulement).
  const queue = useQuery({ queryKey: ['characters', 'queue'], queryFn: fetchReviewQueue, enabled: isStaff });
  // Et celui de l'onglet Staff : les signalements à traiter.
  const reports = useQuery({ queryKey: ['staff', 'reports', 'open'], queryFn: () => fetchReports('open'), enabled: isStaff });
  // Les messages HRP non lus (compteur de l'onglet), tenus à jour en direct.
  const hrp = useQuery({ queryKey: ['hrp', 'channels'], queryFn: fetchChannels, enabled: universe.isSuccess });
  const hrpUnread = (hrp.data ?? []).reduce((n, c) => n + c.unread, 0);
  useHrpRealtime(me.id, isStaff);
  const dms = useQuery({ queryKey: ['dm', 'conversations'], queryFn: fetchConversations, enabled: universe.isSuccess });
  const dmUnread = (dms.data ?? []).reduce((n, c) => n + c.unread, 0);
  useDmRealtime(me.id);

  if (universe.isPending) return <p className="p-6 text-stone-400">Chargement de l’univers…</p>;
  if (universe.isError) {
    // Univers supprimé, ou dont je ne suis plus membre : retour au catalogue.
    const lost = universe.error instanceof ApiError && (universe.error.status === 403 || universe.error.status === 404);
    // 403 : l'univers existe mais je n'en suis pas membre (lien partagé) : je peux le rejoindre.
    const notMember = universe.error instanceof ApiError && universe.error.status === 403;
    return (
      <div className="mx-auto max-w-3xl space-y-2 p-6">
        <p className="text-red-400">{notMember ? 'Tu n’es pas encore membre de cet univers.' : lost ? 'Cet univers n’est plus accessible.' : universe.error.message}</p>
        {notMember && (
          <button
            onClick={() => void joinUniverse(slug).then(() => universe.refetch())}
            className="mr-2 rounded bg-amber-600 px-3 py-1.5 text-sm font-semibold text-stone-950 hover:bg-amber-500"
          >
            Rejoindre l’univers
          </button>
        )}
        <button onClick={onSwitch} className="rounded border border-stone-700 px-3 py-1.5 text-sm hover:bg-stone-900">
          Voir les univers
        </button>
      </div>
    );
  }

  const view = universe.data;
  const go: Go = {
    scene: (scene) => to({ page: 'world', locationId: scene.locationId, sceneId: scene.id }),
    characters: (character) =>
      to({ page: 'mine', newCharacter: character?.kind === 'new', characterId: character && 'id' in character ? character.id : undefined }),
    world: () => to({ page: 'world' }),
    hrp: () => to({ page: 'hrp' }),
    guide: () => to({ page: 'guide' }),
    wiki: () => to({ page: 'wiki' }),
    universe: () => to({ page: view.myRole === 'player' ? 'home' : 'universe' }),
  };
  // Un onglet du staff ouvert par un joueur (lien partagé) : retour à l'accueil.
  const allowed = isStaff || !['queue', 'staff', 'universe'].includes(tab);
  const page: Tab = allowed ? tab : 'home';
  /** Le mode d'ouverture d'un panneau de persos, lu dans l'URL. */
  const characterMode: CharacterMode | undefined = route.newCharacter
    ? { kind: 'new' }
    : route.characterId
      ? { kind: 'view', id: route.characterId }
      : undefined;
  const onCharacterMode = (p: 'mine' | 'all' | 'queue') => (m: CharacterMode) =>
    to({ page: p, newCharacter: m.kind === 'new', characterId: 'id' in m ? m.id : undefined }, { internal: true });
  const sections: NavSection[] = [
    {
      title: 'Jouer',
      items: [
        { page: 'home', label: 'Accueil', icon: '🏠', badge: notifications.unread, hint: 'Tes scènes en attente et tes notifications' },
        { page: 'world', label: 'Lieux et scènes', short: 'Lieux', icon: '🗺️', hint: 'Les lieux de l’univers et les scènes qui s’y jouent' },
        { page: 'mine', label: 'Mes persos', short: 'Persos', icon: '🎭' },
        { page: 'guide', label: 'Guide du joueur', icon: '❓', hint: 'Comment on joue sur Kataru' },
      ],
    },
    {
      title: 'Communauté',
      items: [
        { page: 'messages', label: 'Messages', icon: '✉️', badge: dmUnread },
        { page: 'hrp', label: 'Salons HRP', icon: '💬', badge: hrpUnread },
        { page: 'all', label: 'Annuaire', icon: '📇', hint: 'Tous les persos de l’univers' },
        { page: 'wiki', label: 'Wiki', icon: '📖', hint: 'Le contexte de l’univers' },
      ],
    },
    ...(isStaff
      ? [
          {
            title: 'Staff',
            items: [
              { page: 'queue', label: 'Validation', icon: '✅', badge: queue.data?.length },
              { page: 'staff', label: 'Modération', icon: '🛡️', badge: reports.data?.length },
              { page: 'universe', label: 'Réglages', icon: '⚙️' },
            ] satisfies NavItem[],
          },
        ]
      : []),
  ];
  const onGo = (p: Page) => to(p === 'search' ? { page: p, query: '' } : { page: p });

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      {/* Barre du haut : l'univers, la recherche, le perso actif, mon compte. */}
      <header className="sticky top-0 z-20 border-b border-stone-800 bg-stone-950/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-3 sm:px-5">
          <button onClick={() => to({ page: 'home' })} className="text-lg font-bold tracking-tight text-amber-400">
            Kataru
          </button>
          <span className="text-stone-700">/</span>
          <button onClick={onSwitch} className="min-w-0 truncate text-sm font-semibold hover:text-amber-200" title="Changer d’univers">
            {view.universe.name} <span className="text-stone-500">▾</span>
          </button>
          {view.myRole !== 'player' && (
            <span className="hidden rounded bg-amber-950 px-1.5 text-[10px] uppercase text-amber-400 sm:inline">{view.myRole === 'admin' ? 'admin' : 'MJ'}</span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => onGo('search')}
              className={`rounded-md px-2 py-1 text-sm ${page === 'search' ? 'bg-stone-800 text-stone-100' : 'text-stone-400 hover:bg-stone-900 hover:text-stone-100'}`}
              title="Chercher un perso, une scène, un post, une page du wiki"
            >
              🔍<span className="ml-1 hidden lg:inline">Rechercher</span>
            </button>
            <div className="hidden sm:block">
              <CharacterSelector mine={mine.data ?? []} activeId={view.activeCharacterId} />
            </div>
            <button
              onClick={() => onGo('profile')}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold uppercase ${page === 'profile' ? 'bg-amber-600 text-stone-950' : 'bg-stone-800 text-stone-200 hover:bg-stone-700'}`}
              title={`@${me.username} : mon profil`}
            >
              {me.displayName.slice(0, 1)}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-6 px-3 py-4 sm:px-5 md:grid-cols-[13rem_minmax(0,1fr)]">
        <aside className="hidden md:block">
          <div className="sticky top-20">
            <SideNav sections={sections} current={page} onGo={onGo} />
          </div>
        </aside>
        <main className="min-w-0 space-y-4">
          {/* Sur téléphone, le perso actif passe ici (la barre du haut est trop étroite). */}
          <div className="sm:hidden">
            <CharacterSelector mine={mine.data ?? []} activeId={view.activeCharacterId} />
          </div>
          {view.suspendedUntil && (
            <p className="rounded border border-red-900 bg-red-950/40 p-3 text-sm text-red-200">
              Le staff t’a suspendu dans cet univers jusqu’au {formatUntil(view.suspendedUntil)} : tu peux tout lire, mais plus rien écrire d’ici là. La raison est
              dans tes notifications.
            </p>
          )}

      {page === 'home' && (
        <HomePanel view={view} mine={mine.data ?? []} isStaff={isStaff} notifications={notifications.page} markRead={notifications.markRead} go={go} />
      )}
      {page === 'world' && (
        <WorldPanel
          key={version}
          locationId={route.locationId}
          sceneId={route.sceneId}
          onNavigate={(locationId, sceneId) => to({ page: 'world', locationId, sceneId }, { internal: true })}
          universeName={view.universe.name} isStaff={isStaff} mine={mine.data ?? []} activeId={view.activeCharacterId} meId={me.id} />
      )}
      {page === 'guide' && (
        <GuidePanel
          universeName={view.universe.name}
          go={{ world: go.world, newCharacter: () => go.characters({ kind: 'new' }), hrp: go.hrp, wiki: go.wiki }}
        />
      )}
      {page === 'search' && (
        <SearchPanel
          query={route.query ?? ''}
          go={{
            search: (query) => to({ page: 'search', query }),
            character: (characterId) => to({ page: 'all', characterId }),
            scene: go.scene,
            wiki: (wikiPageId) => to({ page: 'wiki', wikiPageId }),
          }}
        />
      )}
      {page === 'wiki' && (
        <WikiPanel
          pageId={route.wikiPageId}
          creating={route.newWikiPage}
          isStaff={isStaff}
          go={{
            open: (wikiPageId) => to({ page: 'wiki', wikiPageId }),
            create: () => to({ page: 'wiki', newWikiPage: true }),
            home: () => to({ page: 'wiki' }),
          }}
        />
      )}
      {page === 'messages' && (
        <MessagesPanel
          meId={me.id}
          conversationId={route.conversationId}
          dmTo={route.dmTo}
          onSelect={(conversationId) => to({ page: 'messages', conversationId })}
          onNew={() => to({ page: 'messages', dmTo: '' })}
        />
      )}
      {page === 'hrp' && <HrpPanel channelId={route.channelId} isStaff={isStaff} onSelect={(channelId) => to({ page: 'hrp', channelId })} />}
      {(['mine', 'all', 'queue'] as const).map(
        (p) =>
          page === p && (
            <CharactersPanel key={`${p}:${version}`} initial={characterMode} onModeChange={onCharacterMode(p)} onMessage={(dmTo) => to({ page: 'messages', dmTo })} view={view} scope={p} meId={me.id} />
          ),
      )}
      {page === 'staff' && <StaffPanel isAdmin={view.myRole === 'admin'} meId={me.id} onOpenScene={go.scene} />}
      {page === 'universe' && (
        <>
          {view.myRole === 'admin' && <UniverseSettings view={view} />}
          <TemplateEditor template={view.universe.sheetTemplate} />
        </>
      )}
      {page === 'profile' && (
        <>
          <ProfilePanel me={me} />
          <DevZone />
        </>
      )}
        </main>
      </div>
      <BottomNav sections={sections} shortcuts={['home', 'world', 'messages', 'mine']} current={page} onGo={onGo} />
    </div>
  );
}
