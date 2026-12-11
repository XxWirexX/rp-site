import { formatUntil, hasRole, type Me } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError } from '../auth/api';
import { ProfilePanel } from '../auth/ProfilePanel';
import { DevZone } from '../dev/DevZone';
import { CharacterSelector } from '../characters/CharacterSelector';
import { CharactersPanel, type Mode as CharacterMode } from '../characters/CharactersPanel';
import { HomePanel, type Go } from '../home/HomePanel';
import { useNotifications } from '../notifications/useNotifications';
import { WorldPanel } from '../scenes/WorldPanel';
import { fetchReports } from '../staff/api';
import { StaffPanel } from '../staff/StaffPanel';
import { fetchMyCharacters, fetchReviewQueue, fetchUniverse } from './api';
import { TemplateEditor } from './TemplateEditor';
import { UniverseSettings } from './UniverseSettings';

type Tab = 'home' | 'world' | 'mine' | 'all' | 'queue' | 'staff' | 'universe' | 'profile';

/** L'application une fois connecté : barre du haut avec le sélecteur de perso, puis les onglets. */
export function Shell({ me, onSwitch }: { me: Me; onSwitch: () => void }) {
  const universe = useQuery({ queryKey: ['universe'], queryFn: fetchUniverse });
  const mine = useQuery({ queryKey: ['characters', 'mine'], queryFn: fetchMyCharacters });
  const [tab, setTab] = useState<Tab>('home');
  /**
   * Où ouvrir l'onglet suivant (une scène, une fiche). `n` change à chaque
   * navigation : il sert de `key`, ce qui remonte le panneau avec ce point de départ.
   */
  const [target, setTarget] = useState<{ n: number; scene?: { id: string; locationId: string }; character?: CharacterMode }>({ n: 0 });
  const notifications = useNotifications();
  const isStaff = universe.data ? hasRole(universe.data.myRole, 'mj') : false;
  // Le compteur de l'onglet Validation (staff seulement).
  const queue = useQuery({ queryKey: ['characters', 'queue'], queryFn: fetchReviewQueue, enabled: isStaff });
  // Et celui de l'onglet Staff : les signalements à traiter.
  const reports = useQuery({ queryKey: ['staff', 'reports', 'open'], queryFn: () => fetchReports('open'), enabled: isStaff });

  if (universe.isPending) return <p className="text-stone-400">Chargement de l’univers…</p>;
  if (universe.isError) {
    // Univers supprimé, ou dont je ne suis plus membre : retour au catalogue.
    const lost = universe.error instanceof ApiError && (universe.error.status === 403 || universe.error.status === 404);
    return (
      <div className="space-y-2">
        <p className="text-red-400">{lost ? 'Cet univers n’est plus accessible.' : universe.error.message}</p>
        <button onClick={onSwitch} className="rounded border border-stone-700 px-3 py-1.5 text-sm hover:bg-stone-900">
          Voir les univers
        </button>
      </div>
    );
  }

  const view = universe.data;
  const go: Go = {
    scene: (scene) => {
      setTarget((t) => ({ n: t.n + 1, scene }));
      setTab('world');
    },
    characters: (character) => {
      setTarget((t) => ({ n: t.n + 1, character }));
      setTab('mine');
    },
    world: () => {
      setTarget((t) => ({ n: t.n + 1 }));
      setTab('world');
    },
    universe: () => setTab(view.myRole === 'player' ? 'home' : 'universe'),
  };
  const tabs: [Tab, string][] = [
    ['home', `Accueil${notifications.unread ? ` (${notifications.unread})` : ''}`],
    ['world', 'Lieux'],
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

      <nav className="flex gap-1 overflow-x-auto border-b border-stone-800">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              if (id !== tab) setTarget((t) => ({ n: t.n + 1 }));
              setTab(id);
            }}
            className={`px-3 py-2 text-sm ${tab === id ? 'border-b-2 border-amber-500 text-stone-100' : 'text-stone-400 hover:text-stone-200'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'home' && (
        <HomePanel view={view} mine={mine.data ?? []} isStaff={isStaff} notifications={notifications.page} markRead={notifications.markRead} go={go} />
      )}
      {tab === 'world' && (
        <WorldPanel key={target.n} universeName={view.universe.name} initialScene={target.scene} isStaff={isStaff} mine={mine.data ?? []} activeId={view.activeCharacterId} meId={me.id} />
      )}
      {tab === 'mine' && <CharactersPanel key={`mine:${target.n}`} initial={target.character} view={view} scope="mine" meId={me.id} />}
      {tab === 'all' && <CharactersPanel key="all" view={view} scope="all" meId={me.id} />}
      {tab === 'queue' && <CharactersPanel key="queue" view={view} scope="queue" meId={me.id} />}
      {tab === 'staff' && <StaffPanel isAdmin={view.myRole === 'admin'} meId={me.id} onOpenScene={go.scene} />}
      {tab === 'universe' && (
        <>
          {view.myRole === 'admin' && <UniverseSettings view={view} />}
          <TemplateEditor template={view.universe.sheetTemplate} />
        </>
      )}
      {tab === 'profile' && (
        <>
          <ProfilePanel me={me} />
          <DevZone />
        </>
      )}
    </div>
  );
}
