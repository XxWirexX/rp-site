import type { Character, Scene } from '@kataru/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/api';
import { Field, inputClass } from '../auth/Field';
import { fetchCharacters } from '../universe/api';
import { createScene } from './api';

/** Ouvrir une scène dans un lieu : titre, ouverte ou privée, avec quel perso, qui inviter. */
export function NewSceneForm({
  locationId,
  playable,
  activeId,
  onDone,
  onCancel,
}: {
  locationId: string;
  playable: Character[];
  activeId: string | null;
  onDone: (s: Scene) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [visibility, setVisibility] = useState<'open' | 'private'>('open');
  const [characterId, setCharacterId] = useState(playable.find((c) => c.id === activeId)?.id ?? playable[0]?.id ?? '');
  const [invites, setInvites] = useState<string[]>([]);
  const directory = useQuery({ queryKey: ['characters', 'all'], queryFn: fetchCharacters, enabled: visibility === 'private' });

  const create = useMutation({
    mutationFn: () =>
      createScene({
        locationId,
        title,
        summary: summary.trim() || undefined,
        visibility,
        characterId: characterId || null,
        inviteIds: visibility === 'private' ? invites : [],
      }),
    onSuccess: onDone,
  });
  const errors = create.error instanceof ApiError ? create.error.fieldErrors : {};
  const others = (directory.data ?? []).filter((c) => c.status === 'active' && c.id !== characterId);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-lg border border-stone-800 p-4">
      <h3 className="font-semibold">Ouvrir une scène</h3>
      <Field label="Titre" errors={errors.title}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} required maxLength={120} />
      </Field>
      <Field label="Résumé (facultatif)" errors={errors.summary}>
        <textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} className={inputClass} />
      </Field>
      <div className="flex gap-4 text-sm">
        {(['open', 'private'] as const).map((v) => (
          <label key={v} className="flex items-center gap-2">
            <input type="radio" checked={visibility === v} onChange={() => setVisibility(v)} />
            {v === 'open' ? 'Ouverte : tout le monde peut lire et rejoindre' : 'Privée : sur invitation'}
          </label>
        ))}
      </div>
      <Field label="J’entre avec" errors={errors.characterId}>
        <select value={characterId} onChange={(e) => setCharacterId(e.target.value)} className={inputClass}>
          {visibility === 'open' && <option value="">(personne pour l’instant)</option>}
          {playable.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </Field>
      {visibility === 'private' && (
        <fieldset className="space-y-1 text-sm">
          <legend className="text-stone-300">Inviter</legend>
          {others.length === 0 && <p className="text-stone-500">Aucun autre perso actif.</p>}
          <div className="grid max-h-40 grid-cols-2 gap-1 overflow-y-auto">
            {others.map((c) => (
              <label key={c.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={invites.includes(c.id)}
                  onChange={(e) => setInvites(e.target.checked ? [...invites, c.id] : invites.filter((i) => i !== c.id))}
                />
                <span style={c.color ? { color: c.color } : undefined}>{c.name}</span>
                <span className="text-xs text-stone-500">@{c.owner.username}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {create.isError && <p className="text-sm text-red-400">{create.error.message}</p>}
      <div className="flex gap-2">
        <button disabled={create.isPending} className="rounded bg-amber-600 px-3 py-1 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50">
          Ouvrir la scène
        </button>
        <button type="button" onClick={onCancel} className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500">
          Annuler
        </button>
      </div>
    </form>
  );
}
