import { updateProfileSchema, type Me } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError, fetchProviders, logout, updateProfile } from './api';
import { Field, inputClass } from './Field';

/** Les fuseaux connus du navigateur, plus celui du joueur s'il n'y figure pas (ex. « UTC »). */
function timezones(current: string) {
  const list = Intl.supportedValuesOf('timeZone');
  return list.includes(current) ? list : [current, ...list];
}

/** Profil joueur minimal : pseudo, nom affiché, avatar, fuseau horaire. */
export function ProfilePanel({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const providers = useQuery({ queryKey: ['providers'], queryFn: fetchProviders });
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: (form: Record<string, string>) => {
      const parsed = updateProfileSchema.safeParse({ ...form, avatarUrl: form.avatarUrl || null });
      if (!parsed.success) {
        throw new ApiError(400, 'Données invalides', parsed.error.flatten().fieldErrors as Record<string, string[]>);
      }
      return updateProfile(parsed.data);
    },
    onMutate: () => {
      setErrors({});
      setSaved(false);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['me'], updated);
      setSaved(true);
    },
    onError: (e) => e instanceof ApiError && setErrors(e.fieldErrors),
  });

  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: () => queryClient.setQueryData(['me'], null),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    save.mutate(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
  }

  return (
    <section className="space-y-4 rounded-lg border border-stone-800 p-4">
      <header className="flex items-center gap-3">
        {me.avatarUrl ? (
          <img src={me.avatarUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
        ) : (
          <div className="grid h-12 w-12 place-items-center rounded-full bg-stone-700 text-lg font-bold">
            {me.displayName.slice(0, 1).toUpperCase()}
          </div>
        )}
        <div className="flex-1">
          <p className="font-semibold">{me.displayName}</p>
          <p className="text-sm text-stone-400">@{me.username}{me.email && ` · ${me.email}`}</p>
        </div>
        <button onClick={() => signOut.mutate()} className="text-sm text-stone-400 hover:text-stone-200">
          Se déconnecter
        </button>
      </header>

      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <Field label="Pseudo" errors={errors.username}>
          <input name="username" defaultValue={me.username} className={inputClass} />
        </Field>
        <Field label="Nom affiché" errors={errors.displayName}>
          <input name="displayName" defaultValue={me.displayName} className={inputClass} />
        </Field>
        <Field label="URL de l'avatar (https)" errors={errors.avatarUrl}>
          <input name="avatarUrl" defaultValue={me.avatarUrl ?? ''} className={inputClass} />
        </Field>
        <Field label="Fuseau horaire" errors={errors.timezone}>
          <select name="timezone" defaultValue={me.timezone} className={inputClass}>
            {timezones(me.timezone).map((tz) => (
              <option key={tz}>{tz}</option>
            ))}
          </select>
        </Field>
        {save.isError && !(save.error instanceof ApiError && save.error.status === 400) && (
          <p className="text-sm text-red-400">{save.error.message}</p>
        )}
        {saved && <p className="text-sm text-emerald-400">Profil enregistré.</p>}
        <button
          disabled={save.isPending}
          className="rounded bg-amber-600 px-4 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
        >
          Enregistrer
        </button>
      </form>

      {providers.data?.discord && (
        <p className="text-sm text-stone-400">
          Discord :{' '}
          {me.linkedProviders.includes('discord') ? (
            <span className="text-emerald-400">lié</span>
          ) : (
            <a href="/api/auth/discord" className="text-indigo-400 hover:underline">
              lier mon compte Discord
            </a>
          )}
        </p>
      )}
    </section>
  );
}
