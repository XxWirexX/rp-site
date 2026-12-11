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
import { fetchReports } from '../staff/api';
import { StaffPanel } from '../staff/StaffPanel';
import { fetchMyCharacters, fetchReviewQueue, fetchUniverse, joinUniverse } from './api';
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

  if (universe.isPending) return <p className="text-stone-400">Chargement de l’univers…</p>;
  if (universe.isError) {
    // Univers supprimé, ou dont je ne suis plus membre : retour au catalogue.
    const lost = universe.error instanceof ApiError && (universe.error.status === 403 || universe.error.status === 404);
    // 403 : l'univers existe mais je n'en suis pas membre (lien partagé) : je peux le rejoindre.
    const notMember = universe.error instanceof ApiError && universe.error.status === 403;
    return (
      <div className="space-y-2">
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
  const tabs: [Tab, string][] = [
    ['home', `Accueil${notifications.unread ? ` (${notifications.unread})` : ''}`],
    ['world', 'Lieux'],
    ['hrp', `HRP${hrpUnread ? ` (${hrpUnread})` : ''}`],
    ['wiki', 'Wiki'],
    ['messages', `Messages${dmUnread ? ` (${dmUnread})` : ''}`],
    ['mine', 'Mes persos'],
    ['all', 'Annuaire'],
    ...(isStaff
      ? ([
          ['queue', `Validation${queue.data?.length ? ` (${queue.data.length})` : ''}`],
          ['staff', `Staff${reports.data?.length ? ` (${reports.data.length})` : ''}`],
          ['universe', 'Réglages de l’univers'],
        ] as [Tab, string][])
      : []),
    ['profile', 'Profil'],
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-900/60 bg-amber-950/10 p-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-amber-500/80">Univers</p>
          <p className="flex flex-wrap items-baseline gap-x-3 text-xl font-semibold">
            {view.universe.name}
            <button onClick={onSwitch} className="text-xs font-normal text-stone-400 underline hover:text-stone-200">
              Changer d’univers
            </button>
          </p>
          <p className="text-xs text-stone-500">
            @{me.username}
            {view.myRole !== 'player' && ` · ${view.myRole === 'admin' ? 'admin' : 'MJ'} de cet univers`}
          </p>
        </div>
        <CharacterSelector mine={mine.data ?? []} activeId={view.activeCharacterId} />
      </header>

      {view.suspendedUntil && (
        <p className="rounded border border-red-900 bg-red-950/40 p-3 text-sm text-red-200">
          Le staff t’a suspendu dans cet univers jusqu’au {formatUntil(view.suspendedUntil)} : tu peux tout lire, mais plus rien écrire d’ici là. La raison est
          dans tes notifications.
        </p>
      )}

      <nav className="flex items-center gap-1 overflow-x-auto border-b border-stone-800">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => to({ page: id })}
            className={`px-3 py-2 text-sm ${page === id ? 'border-b-2 border-amber-500 text-stone-100' : 'text-stone-400 hover:text-stone-200'}`}
          >
            {label}
          </button>
        ))}
        <button
          onClick={() => to({ page: 'search', query: '' })}
          className={`ml-auto px-3 py-2 text-sm ${page === 'search' ? 'border-b-2 border-amber-500 text-stone-100' : 'text-stone-400 hover:text-stone-200'}`}
          title="Chercher un perso, une scène, un post, une page du wiki"
        >
          🔍 Rechercher
        </button>
      </nav>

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
    </div>
  );
}
