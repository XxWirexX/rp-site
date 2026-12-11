import {
  CHARACTER_STATUS_LABELS,
  hasRole,
  isEditableDraft,
  REVIEW_STATUS_LABELS,
  type Character,
  type ReviewStatus,
  type UniverseView,
} from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { deleteCharacter, fetchCharacters, fetchMyCharacters, fetchReviewQueue, withdrawCharacter } from '../universe/api';
import { CharacterAvatar } from './CharacterAvatar';
import { CharacterForm } from './CharacterForm';
import { CommentThread } from './CommentThread';
import { ReviewActions } from './ReviewActions';
import { SheetView } from './SheetView';

export type Mode = { kind: 'list' } | { kind: 'view'; id: string } | { kind: 'edit'; id: string } | { kind: 'new' };
export type Scope = 'mine' | 'all' | 'queue';

const fetchers = { mine: fetchMyCharacters, all: fetchCharacters, queue: fetchReviewQueue };
const titles = { mine: 'Mes persos', all: 'Tous les persos', queue: 'File de validation' };
const empty = {
  mine: 'Tu n’as pas encore de perso.',
  all: 'Aucun perso validé pour l’instant.',
  queue: 'Rien à valider. Tout est à jour !',
};

const reviewColors: Record<ReviewStatus, string> = {
  draft: 'text-stone-400',
  submitted: 'text-sky-400',
  changes_requested: 'text-amber-400',
  approved: 'text-emerald-400',
  rejected: 'text-red-400',
};

function ReviewBadge({ c }: { c: Character }) {
  if (c.reviewStatus === 'approved') {
    return c.pendingSheet ? <span className="text-sky-400">Modifications en attente</span> : null;
  }
  return <span className={reviewColors[c.reviewStatus]}>{REVIEW_STATUS_LABELS[c.reviewStatus]}</span>;
}

/** Ce que le joueur doit savoir sur l'état de sa candidature. */
function ReviewBanner({ c }: { c: Character }) {
  const text: Partial<Record<ReviewStatus, string>> = {
    draft: 'Brouillon : complète la fiche puis soumets-la au staff.',
    submitted: 'Candidature envoyée : le staff va la relire. Tu peux la retirer pour la modifier.',
    changes_requested: 'Le staff demande des modifications : regarde le suivi en bas, corrige puis soumets à nouveau.',
    rejected: 'Ce perso a été refusé. Tu peux le supprimer pour libérer la place.',
  };
  const t = text[c.reviewStatus];
  return t ? <p className={`rounded border border-stone-800 p-3 text-sm ${reviewColors[c.reviewStatus]}`}>{t}</p> : null;
}

/**
 * « Mes persos », l'annuaire, ou la file de validation du staff :
 * une liste, la fiche d'un perso, et son formulaire.
 */
export function CharactersPanel({
  view,
  scope,
  meId,
  initial,
  onModeChange,
  onMessage,
}: {
  view: UniverseView;
  scope: Scope;
  meId: string;
  initial?: Mode;
  /** Prévient à chaque changement (liste, fiche, édition), pour mettre l'URL à jour. */
  onModeChange?: (mode: Mode) => void;
  /** Écrire au joueur d'un perso (messages privés). */
  onMessage?: (userId: string) => void;
}) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['characters', scope], queryFn: fetchers[scope] });
  const [mode, setModeState] = useState<Mode>(initial ?? { kind: 'list' });
  const setMode = (m: Mode) => {
    setModeState(m);
    onModeChange?.(m);
  };
  // Garde le perso ouvert même s'il sort de la liste (ex. validé, il quitte la file).
  const [opened, setOpened] = useState<Character | null>(null);
  const { universe, myRole } = view;
  const isStaff = hasRole(myRole, 'mj');
  const template = universe.sheetTemplate;

  const characters = list.data ?? [];
  const current = 'id' in mode ? (characters.find((c) => c.id === mode.id) ?? (opened?.id === mode.id ? opened : undefined)) : undefined;
  const alive = characters.filter((c) => (c.status === 'active' || c.status === 'paused') && c.reviewStatus !== 'rejected').length;

  function refresh(c?: Character) {
    void queryClient.invalidateQueries({ queryKey: ['characters'] });
    void queryClient.invalidateQueries({ queryKey: ['universe'] });
    if (c) {
      void queryClient.invalidateQueries({ queryKey: ['comments', c.id] });
      setOpened(c);
    }
  }

  function open(c: Character, kind: 'view' | 'edit' = 'view') {
    setOpened(c);
    setMode({ kind, id: c.id });
  }

  const withdraw = useMutation({ mutationFn: withdrawCharacter, onSuccess: (c) => refresh(c) });
  const remove = useMutation({
    mutationFn: deleteCharacter,
    onSuccess: () => {
      refresh();
      setMode({ kind: 'list' });
    },
  });

  if (mode.kind === 'new' || (mode.kind === 'edit' && current)) {
    return (
      <section className="rounded-lg border border-stone-800 p-4">
        <h2 className="mb-4 text-xl font-semibold">{current ? `Modifier ${current.name}` : 'Nouveau perso'}</h2>
        <CharacterForm
          // Une fois créé, le brouillon se rouvre en modification (et s'enregistre tout seul).
          key={current?.id ?? 'new'}
          template={template}
          character={current}
          isStaff={isStaff}
          isOwner={!current || current.owner.id === meId}
          onDone={(c) => {
            refresh(c);
            open(c, !current && isEditableDraft(c.reviewStatus) ? 'edit' : 'view');
          }}
          onCancel={() => setMode(current ? { kind: 'view', id: current.id } : { kind: 'list' })}
        />
        {current && current.reviewStatus !== 'approved' && <div className="mt-4"><CommentThread characterId={current.id} /></div>}
      </section>
    );
  }

  if (mode.kind === 'view' && current) {
    const isOwner = current.owner.id === meId;
    const reviewable = isStaff && (current.reviewStatus === 'submitted' || current.pendingSheet !== null);
    const editable =
      current.canEdit && (isStaff || (current.reviewStatus !== 'submitted' && current.reviewStatus !== 'rejected'));
    const deletable = current.canEdit && ['draft', 'changes_requested', 'rejected'].includes(current.reviewStatus);
    return (
      <section className="space-y-4 rounded-lg border border-stone-800 p-4">
        <button onClick={() => setMode({ kind: 'list' })} className="text-sm text-stone-400 hover:text-stone-200">
          ← Retour
        </button>
        <header className="flex flex-wrap items-center gap-3">
          <CharacterAvatar character={current} size="h-16 w-16" />
          <div className="flex-1">
            <h2 className="text-2xl font-semibold" style={current.color ? { color: current.color } : undefined}>
              {current.name}
            </h2>
            <p className="text-sm text-stone-400">
              {current.reviewStatus === 'approved' ? CHARACTER_STATUS_LABELS[current.status] : <ReviewBadge c={current} />} · joué
              par @{current.owner.username}
            </p>
          </div>
          <div className="flex gap-2">
            {!isOwner && onMessage && (
              <button onClick={() => onMessage(current.owner.id)} className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500">
                Écrire à @{current.owner.username}
              </button>
            )}
            {isOwner && current.reviewStatus === 'submitted' && (
              <button
                disabled={withdraw.isPending}
                onClick={() => withdraw.mutate(current.id)}
                className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500"
              >
                Retirer la candidature
              </button>
            )}
            {editable && (
              <button onClick={() => setMode({ kind: 'edit', id: current.id })} className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500">
                {isEditableDraft(current.reviewStatus) && isOwner ? 'Continuer la fiche' : 'Modifier'}
              </button>
            )}
            {deletable && (
              <button
                disabled={remove.isPending}
                onClick={() => window.confirm(`Supprimer ${current.name} ?`) && remove.mutate(current.id)}
                className="rounded border border-red-900 px-3 py-1 text-sm text-red-300 hover:border-red-700"
              >
                Supprimer
              </button>
            )}
          </div>
        </header>
        {isOwner && <ReviewBanner c={current} />}
        {reviewable && <ReviewActions character={current} onDone={refresh} />}
        {current.pendingSheet && (
          <div className="space-y-2 rounded border border-sky-900 p-3">
            <h3 className="text-sm font-semibold text-sky-300">Modifications proposées (en attente du staff)</h3>
            <SheetView template={template} character={{ ...current, sheet: current.pendingSheet }} />
          </div>
        )}
        {current.pendingSheet && <h3 className="text-sm font-semibold text-stone-400">Fiche en vigueur</h3>}
        <SheetView template={template} character={current} />
        {current.canEdit && <CommentThread characterId={current.id} />}
      </section>
    );
  }

  const full = alive >= universe.maxCharactersPerUser;
  return (
    <section className="space-y-3 rounded-lg border border-stone-800 p-4">
      <header className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">{titles[scope]}</h2>
          <p className="text-xs text-stone-500">
            Dans l’univers {universe.name} : chaque univers a ses propres persos et son propre modèle de fiche.
          </p>
        </div>
        {scope === 'mine' && (
          <div className="flex items-center gap-3 text-sm text-stone-400">
            <span>
              {alive} / {universe.maxCharactersPerUser}
            </span>
            <button
              onClick={() => setMode({ kind: 'new' })}
              disabled={full}
              title={full ? 'Limite de persos atteinte : archive ou supprime un perso pour en créer un autre' : undefined}
              className="rounded bg-amber-600 px-3 py-1 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
            >
              Nouveau perso
            </button>
          </div>
        )}
      </header>
      {list.isPending && <p className="text-sm text-stone-400">Chargement…</p>}
      {list.isError && <p className="text-sm text-red-400">{list.error.message}</p>}
      {list.isSuccess && characters.length === 0 && <p className="text-sm text-stone-500">{empty[scope]}</p>}
      <ul className="divide-y divide-stone-800">
        {characters.map((c) => (
          <li key={c.id}>
            <button onClick={() => open(c)} className="flex w-full items-center gap-3 py-2 text-left hover:bg-stone-900">
              <CharacterAvatar character={c} />
              <span className="flex-1">
                <span className="font-medium" style={c.color ? { color: c.color } : undefined}>
                  {c.name}
                </span>
                {c.id === view.activeCharacterId && <span className="ml-2 text-xs text-emerald-400">actif</span>}
                <span className="block text-xs text-stone-500">
                  {c.reviewStatus === 'approved' && CHARACTER_STATUS_LABELS[c.status]}{' '}
                  <ReviewBadge c={c} />
                  {scope !== 'mine' && ` · @${c.owner.username}`}
                  {scope === 'queue' && c.submittedAt && ` · ${new Date(c.submittedAt).toLocaleDateString('fr')}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
