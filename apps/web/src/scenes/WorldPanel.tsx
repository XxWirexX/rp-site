import { buildLocationTree, SCENE_STATUS_LABELS, type Character, type Location, type LocationNode, type Scene } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { deleteLocation, fetchLocationPresence, fetchLocations, fetchScenes } from './api';
import { LocationForm } from './LocationForm';
import { NewSceneForm } from './NewSceneForm';
import { SceneView } from './SceneView';

const ago = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'pas encore de post';

/** Une branche de l'arbre des lieux. */
function TreeItem({ node, selected, onSelect, depth, here }: { node: LocationNode; selected: string | null; onSelect: (id: string) => void; depth: number; here: Record<string, unknown[]> }) {
  return (
    <li>
      <button
        onClick={() => onSelect(node.id)}
        className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-sm ${selected === node.id ? 'bg-stone-800 text-stone-100' : 'text-stone-300 hover:bg-stone-900'}`}
        style={{ paddingLeft: `${0.5 + depth * 0.9}rem` }}
      >
        <span className="truncate">
          {node.name}
          {here[node.id]?.length ? <span className="ml-1 text-emerald-400" title="Des joueurs sont là">●</span> : null}
        </span>
        {node.ongoingScenes > 0 && <span className="ml-2 rounded bg-amber-900/60 px-1.5 text-xs text-amber-200">{node.ongoingScenes}</span>}
      </button>
      {node.children.length > 0 && (
        <ul>
          {node.children.map((c) => (
            <TreeItem key={c.id} node={c} selected={selected} onSelect={onSelect} depth={depth + 1} here={here} />
          ))}
        </ul>
      )}
    </li>
  );
}

function SceneCard({ scene, onOpen }: { scene: Scene; onOpen: () => void }) {
  return (
    <li>
      <button onClick={onOpen} className="w-full rounded border border-stone-800 p-3 text-left hover:border-stone-600">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{scene.title}</span>
          {scene.visibility === 'private' && <span className="text-xs text-sky-400">privée</span>}
          {scene.status === 'ended' && <span className="text-xs text-stone-500">{SCENE_STATUS_LABELS.ended.toLowerCase()}</span>}
        </div>
        {scene.summary && <p className="mt-1 line-clamp-2 text-sm text-stone-400">{scene.summary}</p>}
        <p className="mt-1 text-xs text-stone-500">
          {scene.participants.map((p) => p.name).join(', ') || 'Aucun participant'} · {scene.postCount} post{scene.postCount > 1 ? 's' : ''} ·{' '}
          {ago(scene.lastPostAt)}
        </p>
      </button>
    </li>
  );
}

type Mode = { kind: 'view' } | { kind: 'new-location'; parentId: string | null } | { kind: 'edit-location' } | { kind: 'new-scene' };

/**
 * L'onglet Lieux : l'arbre à gauche, le lieu choisi et ses scènes à droite.
 * Ouvrir une scène l'affiche en grand, avec un bouton retour.
 */
export function WorldPanel({
  universeName,
  isStaff,
  mine,
  activeId,
  meId,
  locationId,
  sceneId: initialSceneId,
  onNavigate,
}: {
  /** Les lieux affichés sont ceux de cet univers (rappelé en titre). */
  universeName: string;
  isStaff: boolean;
  mine: Character[];
  activeId: string | null;
  meId: string;
  /** Le lieu et la scène à ouvrir (lus dans l'URL). */
  locationId?: string;
  sceneId?: string;
  /** Prévient quand on change de lieu ou de scène, pour mettre l'URL à jour. */
  onNavigate: (locationId?: string, sceneId?: string) => void;
}) {
  const queryClient = useQueryClient();
  const locations = useQuery({ queryKey: ['locations'], queryFn: fetchLocations });
  // Qui est là, lieu par lieu : rafraîchi toutes les 20 s tant que l'onglet est ouvert.
  const presence = useQuery({ queryKey: ['locations', 'presence'], queryFn: fetchLocationPresence, refetchInterval: 20_000 });
  const [selectedId, setSelected] = useState<string | null>(locationId ?? null);
  const [sceneId, setScene] = useState<string | null>(initialSceneId ?? null);
  const setSelectedId = (id: string | null) => {
    setSelected(id);
    onNavigate(id ?? undefined);
  };
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const all = locations.data ?? [];
  const tree = buildLocationTree(all);
  const selected: Location | undefined = all.find((l) => l.id === selectedId) ?? (selectedId ? undefined : tree[0]);
  const scenes = useQuery({ queryKey: ['scenes', selected?.id], queryFn: () => fetchScenes(selected!.id), enabled: Boolean(selected) });
  const setSceneId = (id: string | null) => {
    setScene(id);
    onNavigate(selected?.id, id ?? undefined);
  };
  const playable = mine.filter((c) => c.status === 'active' && c.reviewStatus === 'approved');

  const remove = useMutation({
    mutationFn: deleteLocation,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['locations'] });
      setSelectedId(selected?.parentId ?? null);
    },
  });

  if (sceneId) {
    return (
      <SceneView
        sceneId={sceneId}
        location={selected}
        playable={playable}
        activeId={activeId}
        meId={meId}
        isStaff={isStaff}
        onBack={() => {
          setSceneId(null);
          void queryClient.invalidateQueries({ queryKey: ['scenes'] });
          void queryClient.invalidateQueries({ queryKey: ['locations'] });
        }}
      />
    );
  }

  const path: Location[] = [];
  for (let l = selected; l; l = all.find((x) => x.id === l!.parentId)) path.unshift(l);
  const ongoing = (scenes.data ?? []).filter((s) => s.status === 'ongoing');
  const ended = (scenes.data ?? []).filter((s) => s.status === 'ended');

  return (
    <div className="grid gap-4 md:grid-cols-[15rem_1fr]">
      <aside className="space-y-2 rounded-lg border border-stone-800 p-2">
        <h2 className="px-2 text-sm font-semibold uppercase tracking-wide text-stone-400">Lieux de {universeName}</h2>
        {locations.isPending && <p className="px-2 text-sm text-stone-500">Chargement…</p>}
        {locations.data?.length === 0 && (
          <p className="px-2 text-sm text-stone-500">{isStaff ? 'Aucun lieu : crée le premier.' : 'Le staff n’a pas encore créé de lieu.'}</p>
        )}
        <ul>
          {tree.map((n) => (
            <TreeItem key={n.id} node={n} selected={selected?.id ?? null} depth={0} here={presence.data ?? {}} onSelect={(id) => { setSelectedId(id); setMode({ kind: 'view' }); }} />
          ))}
        </ul>
        {isStaff && (
          <button onClick={() => setMode({ kind: 'new-location', parentId: null })} className="w-full rounded px-2 py-1 text-left text-sm text-amber-400 hover:bg-stone-900">
            + Lieu à la racine
          </button>
        )}
      </aside>

      <div className="min-w-0 space-y-4">
        {mode.kind === 'new-location' && (
          <LocationForm
            parentId={mode.parentId}
            all={all}
            onDone={(l) => { setSelectedId(l.id); setMode({ kind: 'view' }); }}
            onCancel={() => setMode({ kind: 'view' })}
          />
        )}
        {mode.kind === 'edit-location' && selected && (
          <LocationForm
            location={selected}
            parentId={selected.parentId}
            all={all}
            onDone={() => setMode({ kind: 'view' })}
            onCancel={() => setMode({ kind: 'view' })}
          />
        )}
        {mode.kind !== 'new-location' && mode.kind !== 'edit-location' && selected && (
          <section className="space-y-4 rounded-lg border border-stone-800 p-4">
            <p className="text-xs text-stone-500">{path.map((l) => l.name).join(' › ')}</p>
            <header className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-2xl font-semibold">{selected.name}</h2>
              {isStaff && (
                <div className="flex flex-wrap gap-2 text-sm">
                  <button onClick={() => setMode({ kind: 'new-location', parentId: selected.id })} className="rounded border border-stone-700 px-2 py-1 hover:border-stone-500">
                    + Sous-lieu
                  </button>
                  <button onClick={() => setMode({ kind: 'edit-location' })} className="rounded border border-stone-700 px-2 py-1 hover:border-stone-500">
                    Modifier
                  </button>
                  <button
                    disabled={remove.isPending}
                    onClick={() => window.confirm(`Supprimer ${selected.name} ?`) && remove.mutate(selected.id)}
                    className="rounded border border-red-900 px-2 py-1 text-red-300 hover:border-red-700"
                  >
                    Supprimer
                  </button>
                </div>
              )}
            </header>
            {remove.isError && <p className="text-sm text-red-400">{remove.error.message}</p>}
            {selected.imageUrl && <img src={selected.imageUrl} alt="" className="max-h-64 w-full rounded object-cover" />}
            {selected.description && <p className="whitespace-pre-wrap text-stone-300">{selected.description}</p>}
            {presence.data?.[selected.id]?.length ? (
              <p className="text-sm text-emerald-400">Présents : {presence.data[selected.id]!.map((v) => v.displayName).join(', ')}</p>
            ) : null}

            {mode.kind === 'new-scene' ? (
              <NewSceneForm
                locationId={selected.id}
                playable={playable}
                activeId={activeId}
                onDone={(s) => {
                  setMode({ kind: 'view' });
                  void queryClient.invalidateQueries({ queryKey: ['scenes'] });
                  setSceneId(s.id);
                }}
                onCancel={() => setMode({ kind: 'view' })}
              />
            ) : (
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Scènes en cours</h3>
                <button
                  onClick={() => setMode({ kind: 'new-scene' })}
                  disabled={playable.length === 0}
                  title={playable.length === 0 ? 'Il te faut un perso validé et actif' : undefined}
                  className="rounded bg-amber-600 px-3 py-1 text-sm font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
                >
                  Ouvrir une scène
                </button>
              </div>
            )}
            {mode.kind !== 'new-scene' && playable.length === 0 && (
              <p className="text-sm text-stone-500">Pour ouvrir ou rejoindre une scène, il te faut un perso validé par le staff. Tu peux déjà lire les scènes.</p>
            )}
            {scenes.isSuccess && ongoing.length === 0 && (
              <p className="text-sm text-stone-500">
                Personne ne joue ici pour l’instant.{playable.length > 0 && ' Lance la première scène : donne-lui un titre, puis écris le premier post.'}
              </p>
            )}
            <ul className="space-y-2">
              {ongoing.map((s) => (
                <SceneCard key={s.id} scene={s} onOpen={() => setSceneId(s.id)} />
              ))}
            </ul>
            {ended.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm text-stone-400">Scènes terminées ({ended.length})</summary>
                <ul className="mt-2 space-y-2">
                  {ended.map((s) => (
                    <SceneCard key={s.id} scene={s} onOpen={() => setSceneId(s.id)} />
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
