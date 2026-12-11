import { hasRole, type Me } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ProfilePanel } from '../auth/ProfilePanel';
import { DevZone } from '../dev/DevZone';
import { CharacterSelector } from '../characters/CharacterSelector';
import { CharactersPanel, type Mode as CharacterMode } from '../characters/CharactersPanel';
import { HomePanel, type Go } from '../home/HomePanel';
import { useNotifications } from '../notifications/useNotifications';
import { WorldPanel } from '../scenes/WorldPanel';
import { fetchMyCharacters, fetchReviewQueue, fetchUniverse } from './api';
import { TemplateEditor } from './TemplateEditor';
import { UniverseSettings } from './UniverseSettings';

type Tab = 'home' | 'world' | 'mine' | 'all' | 'queue' | 'universe' | 'profile';

/** L'application une fois connecté : barre du haut avec le sélecteur de perso, puis les onglets. */
export function Shell({ me }: { me: Me }) {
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

  if (universe.isPending) return <p className="text-stone-400">Chargement de l’univers…</p>;
  if (universe.isError) return <p className="text-red-400">{universe.error.message}</p>;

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
          ['universe', 'Univers'],
        ] as [Tab, string][])
      : []),
    ['profile', 'Profil'],
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-800 p-3">
        <div>
          <p className="font-semibold">{view.universe.name}</p>
          <p className="text-xs text-stone-500">
            @{me.username}
            {view.myRole !== 'player' && ` · ${view.myRole === 'admin' ? 'admin' : 'MJ'}`}
          </p>
        </div>
        <CharacterSelector mine={mine.data ?? []} activeId={view.activeCharacterId} />
      </header>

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
        <WorldPanel key={target.n} initialScene={target.scene} isStaff={isStaff} mine={mine.data ?? []} activeId={view.activeCharacterId} meId={me.id} />
      )}
      {tab === 'mine' && <CharactersPanel key={`mine:${target.n}`} initial={target.character} view={view} scope="mine" meId={me.id} />}
      {tab === 'all' && <CharactersPanel key="all" view={view} scope="all" meId={me.id} />}
      {tab === 'queue' && <CharactersPanel key="queue" view={view} scope="queue" meId={me.id} />}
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
