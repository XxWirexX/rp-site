import { createUniverseSchema, type UniverseSummary } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../auth/api';
import { Field, inputClass } from '../auth/Field';
import { createUniverse, fetchUniverses, joinUniverse } from './api';

const ROLE_LABELS = { player: 'joueur', mj: 'MJ', admin: 'admin' } as const;

/**
 * Le catalogue des univers : ceux où je joue, ceux que je peux rejoindre, et
 * de quoi en créer un. C'est l'écran d'arrivée tant qu'aucun univers n'est choisi.
 */
export function UniversesPanel({ onEnter }: { onEnter: (slug: string) => void }) {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['universes'], queryFn: fetchUniverses });
  const [creating, setCreating] = useState(false);

  const join = useMutation({
    mutationFn: joinUniverse,
    onSuccess: (view) => {
      void queryClient.invalidateQueries({ queryKey: ['universes'] });
      onEnter(view.universe.slug);
    },
  });

  const mine = (list.data ?? []).filter((u) => u.myRole);
  const others = (list.data ?? []).filter((u) => !u.myRole);

  return (
    <div className="space-y-4">
      <section className="space-y-2 rounded-lg border border-amber-900/60 bg-amber-950/20 p-4">
        <h2 className="text-xl font-semibold">Choisis ton univers</h2>
        <p className="text-sm text-stone-300">
          Sur Kataru, tout se passe <strong>dans un univers</strong> : un monde de RP avec ses propres lieux, son
          propre modèle de fiche, ses persos et son staff. Un perso créé dans un univers n’existe que là-bas.
        </p>
      </section>

      {list.isPending && <p className="text-stone-400">Chargement des univers…</p>}
      {list.isError && <p className="text-red-400">{list.error.message}</p>}

      {mine.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Mes univers</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {mine.map((u) => (
              <UniverseCard key={u.id} universe={u} action={{ label: 'Entrer', run: () => onEnter(u.slug) }} />
            ))}
          </ul>
        </section>
      )}

      {others.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-stone-400">À découvrir</h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {others.map((u) => (
              <UniverseCard
                key={u.id}
                universe={u}
                action={{ label: 'Rejoindre', run: () => join.mutate(u.slug), busy: join.isPending && join.variables === u.slug }}
              />
            ))}
          </ul>
          {join.isError && <p className="text-sm text-red-400">{join.error.message}</p>}
        </section>
      )}

      <section className="rounded-lg border border-stone-800 p-4">
        {creating ? (
          <CreateUniverseForm onCancel={() => setCreating(false)} onCreated={onEnter} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-stone-400">Tu veux lancer ton propre RP ? Tu en seras l’admin.</p>
            <button onClick={() => setCreating(true)} className="rounded border border-amber-600 px-3 py-1.5 text-sm text-amber-400 hover:bg-amber-950">
              Créer un univers
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

function UniverseCard({
  universe,
  action,
}: {
  universe: UniverseSummary;
  action: { label: string; run: () => void; busy?: boolean };
}) {
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-stone-800 p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-lg font-semibold">{universe.name}</p>
        {universe.myRole && universe.myRole !== 'player' && (
          <span className="rounded bg-stone-800 px-2 py-0.5 text-xs text-stone-300">{ROLE_LABELS[universe.myRole]}</span>
        )}
      </div>
      {universe.description && <p className="line-clamp-3 text-sm text-stone-400">{universe.description}</p>}
      <div className="mt-auto flex items-center justify-between pt-2">
        <span className="text-xs text-stone-500">
          {universe.memberCount} membre{universe.memberCount > 1 ? 's' : ''}
        </span>
        <button
          onClick={action.run}
          disabled={action.busy}
          className="rounded bg-amber-600 px-3 py-1.5 text-sm font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
        >
          {action.label}
        </button>
      </div>
    </li>
  );
}

function CreateUniverseForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (slug: string) => void }) {
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});

  const create = useMutation({
    mutationFn: (form: FormData) => {
      const parsed = createUniverseSchema.safeParse({
        name: form.get('name'),
        description: (form.get('description') as string) || null,
      });
      if (!parsed.success) throw new ApiError(400, 'Données invalides', parsed.error.flatten().fieldErrors);
      return createUniverse(parsed.data);
    },
    onMutate: () => setErrors({}),
    onSuccess: (view) => {
      void queryClient.invalidateQueries({ queryKey: ['universes'] });
      onCreated(view.universe.slug);
    },
    onError: (e) => e instanceof ApiError && setErrors(e.fieldErrors),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    create.mutate(new FormData(e.currentTarget));
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <h3 className="text-lg font-semibold">Nouvel univers</h3>
      <p className="text-sm text-stone-400">
        Tu en deviens l’admin. Ensuite, depuis l’accueil de l’univers : décris la fiche de perso, puis crée les lieux.
      </p>
      <Field label="Nom" errors={errors.name}>
        <input name="name" placeholder="Ex. : L’Ère des Shinobi" className={inputClass} autoFocus />
      </Field>
      <Field label="Description (facultatif)" errors={errors.description}>
        <textarea name="description" rows={3} placeholder="L’ambiance, l’époque, ce qu’on y joue…" className={inputClass} />
      </Field>
      {create.isError && !(create.error instanceof ApiError && create.error.status === 400) && (
        <p className="text-sm text-red-400">{create.error.message}</p>
      )}
      <div className="flex gap-2">
        <button disabled={create.isPending} className="rounded bg-amber-600 px-4 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50">
          Créer
        </button>
        <button type="button" onClick={onCancel} className="rounded px-4 py-2 text-stone-400 hover:text-stone-200">
          Annuler
        </button>
      </div>
    </form>
  );
}
