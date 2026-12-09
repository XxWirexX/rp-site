import { CHARACTER_STATUS_LABELS, hasRole, type Character, type UniverseView } from '@kataru/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchCharacters, fetchMyCharacters } from '../universe/api';
import { CharacterAvatar } from './CharacterAvatar';
import { CharacterForm } from './CharacterForm';
import { SheetView } from './SheetView';

type Mode = { kind: 'list' } | { kind: 'view'; id: string } | { kind: 'edit'; id: string } | { kind: 'new' };

/**
 * « Mes persos » (scope = mine) ou l'annuaire de l'univers (scope = all) :
 * une liste, la fiche d'un perso, et son formulaire.
 */
export function CharactersPanel({ view, scope }: { view: UniverseView; scope: 'mine' | 'all' }) {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ['characters', scope],
    queryFn: scope === 'mine' ? fetchMyCharacters : fetchCharacters,
  });
  const [mode, setMode] = useState<Mode>({ kind: 'list' });
  const { universe, myRole } = view;
  const isStaff = hasRole(myRole, 'mj');
  const template = universe.sheetTemplate;

  const characters = list.data ?? [];
  const current = 'id' in mode ? characters.find((c) => c.id === mode.id) : undefined;
  const alive = characters.filter((c) => c.status === 'active' || c.status === 'paused').length;

  function saved(c: Character) {
    void queryClient.invalidateQueries({ queryKey: ['characters'] });
    void queryClient.invalidateQueries({ queryKey: ['universe'] });
    setMode({ kind: 'view', id: c.id });
  }

  if (mode.kind === 'new' || (mode.kind === 'edit' && current)) {
    return (
      <section className="rounded-lg border border-stone-800 p-4">
        <h2 className="mb-4 text-xl font-semibold">{current ? `Modifier ${current.name}` : 'Nouveau perso'}</h2>
        <CharacterForm
          template={template}
          character={current}
          isStaff={isStaff}
          onDone={saved}
          onCancel={() => setMode(current ? { kind: 'view', id: current.id } : { kind: 'list' })}
        />
      </section>
    );
  }

  if (mode.kind === 'view' && current) {
    return (
      <section className="space-y-4 rounded-lg border border-stone-800 p-4">
        <button onClick={() => setMode({ kind: 'list' })} className="text-sm text-stone-400 hover:text-stone-200">
          ← Retour
        </button>
        <header className="flex items-center gap-3">
          <CharacterAvatar character={current} size="h-16 w-16" />
          <div className="flex-1">
            <h2 className="text-2xl font-semibold" style={current.color ? { color: current.color } : undefined}>
              {current.name}
            </h2>
            <p className="text-sm text-stone-400">
              {CHARACTER_STATUS_LABELS[current.status]} · joué par @{current.owner.username}
            </p>
          </div>
          {current.canEdit && (
            <button onClick={() => setMode({ kind: 'edit', id: current.id })} className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500">
              Modifier
            </button>
          )}
        </header>
        <SheetView template={template} character={current} />
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-lg border border-stone-800 p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">{scope === 'mine' ? 'Mes persos' : 'Tous les persos'}</h2>
        {scope === 'mine' && (
          <div className="flex items-center gap-3 text-sm text-stone-400">
            <span>
              {alive} / {universe.maxCharactersPerUser}
            </span>
            <button
              onClick={() => setMode({ kind: 'new' })}
              disabled={alive >= universe.maxCharactersPerUser}
              title={alive >= universe.maxCharactersPerUser ? 'Limite de persos atteinte : archive un perso pour en créer un autre' : undefined}
              className="rounded bg-amber-600 px-3 py-1 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
            >
              Nouveau perso
            </button>
          </div>
        )}
      </header>
      {list.isPending && <p className="text-sm text-stone-400">Chargement…</p>}
      {list.isError && <p className="text-sm text-red-400">{list.error.message}</p>}
      {list.isSuccess && characters.length === 0 && (
        <p className="text-sm text-stone-500">{scope === 'mine' ? 'Tu n’as pas encore de perso.' : 'Aucun perso pour l’instant.'}</p>
      )}
      <ul className="divide-y divide-stone-800">
        {characters.map((c) => (
          <li key={c.id}>
            <button onClick={() => setMode({ kind: 'view', id: c.id })} className="flex w-full items-center gap-3 py-2 text-left hover:bg-stone-900">
              <CharacterAvatar character={c} />
              <span className="flex-1">
                <span className="font-medium" style={c.color ? { color: c.color } : undefined}>
                  {c.name}
                </span>
                {c.id === view.activeCharacterId && <span className="ml-2 text-xs text-emerald-400">actif</span>}
                <span className="block text-xs text-stone-500">
                  {CHARACTER_STATUS_LABELS[c.status]}
                  {scope === 'all' && ` · @${c.owner.username}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
