import { hasRole, type Me } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ProfilePanel } from '../auth/ProfilePanel';
import { DevZone } from '../dev/DevZone';
import { CharacterSelector } from '../characters/CharacterSelector';
import { CharactersPanel } from '../characters/CharactersPanel';
import { WorldPanel } from '../scenes/WorldPanel';
import { fetchMyCharacters, fetchReviewQueue, fetchUniverse } from './api';
import { TemplateEditor } from './TemplateEditor';
import { UniverseSettings } from './UniverseSettings';

type Tab = 'world' | 'mine' | 'all' | 'queue' | 'universe' | 'profile';

/** L'application une fois connecté : barre du haut avec le sélecteur de perso, puis les onglets. */
export function Shell({ me }: { me: Me }) {
  const universe = useQuery({ queryKey: ['universe'], queryFn: fetchUniverse });
  const mine = useQuery({ queryKey: ['characters', 'mine'], queryFn: fetchMyCharacters });
  const [tab, setTab] = useState<Tab>('world');
  const isStaff = universe.data ? hasRole(universe.data.myRole, 'mj') : false;
  // Le compteur de l'onglet Validation (staff seulement).
  const queue = useQuery({ queryKey: ['characters', 'queue'], queryFn: fetchReviewQueue, enabled: isStaff });

  if (universe.isPending) return <p className="text-stone-400">Chargement de l’univers…</p>;
  if (universe.isError) return <p className="text-red-400">{universe.error.message}</p>;

  const view = universe.data;
  const tabs: [Tab, string][] = [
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

      <nav className="flex gap-1 border-b border-stone-800">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-2 text-sm ${tab === id ? 'border-b-2 border-amber-500 text-stone-100' : 'text-stone-400 hover:text-stone-200'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === 'world' && <WorldPanel isStaff={isStaff} mine={mine.data ?? []} activeId={view.activeCharacterId} meId={me.id} />}
      {tab === 'mine' && <CharactersPanel key="mine" view={view} scope="mine" meId={me.id} />}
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
