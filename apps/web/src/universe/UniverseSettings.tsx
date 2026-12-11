import type { UniverseView } from '@kataru/shared';
import { updateUniverseSchema } from '@kataru/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/api';
import { Field, inputClass } from '../auth/Field';
import { updateUniverse } from './api';

/** Réglages de l'univers (admin) : nom, description, quota de persos. */
export function UniverseSettings({ view }: { view: UniverseView }) {
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [saved, setSaved] = useState(false);
  const { universe } = view;

  const save = useMutation({
    mutationFn: (form: FormData) => {
      const parsed = updateUniverseSchema.safeParse({
        name: form.get('name'),
        description: (form.get('description') as string) || null,
        maxCharactersPerUser: Number(form.get('maxCharactersPerUser')),
      });
      if (!parsed.success) throw new ApiError(400, 'Données invalides', parsed.error.flatten().fieldErrors);
      return updateUniverse(parsed.data);
    },
    onMutate: () => {
      setErrors({});
      setSaved(false);
    },
    onSuccess: (v) => {
      queryClient.setQueryData(['universe'], v);
      void queryClient.invalidateQueries({ queryKey: ['universes'] });
      setSaved(true);
    },
    onError: (e) => e instanceof ApiError && setErrors(e.fieldErrors),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(new FormData(e.currentTarget));
  }

  return (
    <section className="rounded-lg border border-stone-800 p-4">
      <h2 className="mb-4 text-xl font-semibold">Univers</h2>
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <Field label="Nom" errors={errors.name}>
          <input name="name" defaultValue={universe.name} className={inputClass} />
        </Field>
        <Field label="Description" errors={errors.description}>
          <textarea name="description" rows={3} defaultValue={universe.description ?? ''} className={inputClass} />
        </Field>
        <Field label="Persos actifs ou en pause par joueur" errors={errors.maxCharactersPerUser}>
          <input name="maxCharactersPerUser" type="number" min={1} max={50} defaultValue={universe.maxCharactersPerUser} className={inputClass} />
        </Field>
        {save.isError && !(save.error instanceof ApiError && save.error.status === 400) && (
          <p className="text-sm text-red-400">{save.error.message}</p>
        )}
        {saved && <p className="text-sm text-emerald-400">Univers enregistré.</p>}
        <button disabled={save.isPending} className="rounded bg-amber-600 px-4 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50">
          Enregistrer
        </button>
      </form>
    </section>
  );
}
