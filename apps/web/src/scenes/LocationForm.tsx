import type { Location } from '@kataru/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/api';
import { Field, inputClass } from '../auth/Field';
import { createLocation, updateLocation } from './api';

/** Créer ou modifier un lieu (staff). `parentId` range le lieu dans un autre. */
export function LocationForm({
  location,
  parentId,
  all,
  onDone,
  onCancel,
}: {
  location?: Location;
  parentId: string | null;
  all: Location[];
  onDone: (l: Location) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(location?.name ?? '');
  const [description, setDescription] = useState(location?.description ?? '');
  const [imageUrl, setImageUrl] = useState(location?.imageUrl ?? '');
  const [parent, setParent] = useState(location ? location.parentId : parentId);
  const [position, setPosition] = useState(location?.position ?? 0);

  const save = useMutation({
    mutationFn: () => {
      const input = {
        name,
        description: description.trim() || null,
        imageUrl: imageUrl.trim() || null,
        parentId: parent,
        position,
      };
      return location ? updateLocation(location.id, input) : createLocation(input);
    },
    onSuccess: (l) => {
      void queryClient.invalidateQueries({ queryKey: ['locations'] });
      onDone(l);
    },
  });
  const errors = save.error instanceof ApiError ? save.error.fieldErrors : {};

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    save.mutate();
  }

  // On ne propose pas de ranger un lieu dans lui-même (le serveur refuse aussi ses sous-lieux).
  const parents = all.filter((l) => l.id !== location?.id);

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-lg border border-stone-800 p-4">
      <h3 className="font-semibold">{location ? `Modifier ${location.name}` : 'Nouveau lieu'}</h3>
      <Field label="Nom" errors={errors.name}>
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required maxLength={80} />
      </Field>
      <Field label="Dans" errors={errors.parentId}>
        <select value={parent ?? ''} onChange={(e) => setParent(e.target.value || null)} className={inputClass}>
          <option value="">(à la racine)</option>
          {parents.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Description" errors={errors.description}>
        <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
      </Field>
      <Field label="Image (URL https)" errors={errors.imageUrl}>
        <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className={inputClass} placeholder="https://…" />
      </Field>
      <Field label="Ordre (plus petit = plus haut)" errors={errors.position}>
        <input type="number" min={0} value={position} onChange={(e) => setPosition(Number(e.target.value))} className={inputClass} />
      </Field>
      {save.isError && <p className="text-sm text-red-400">{save.error.message}</p>}
      <div className="flex gap-2">
        <button disabled={save.isPending} className="rounded bg-amber-600 px-3 py-1 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50">
          Enregistrer
        </button>
        <button type="button" onClick={onCancel} className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500">
          Annuler
        </button>
      </div>
    </form>
  );
}
