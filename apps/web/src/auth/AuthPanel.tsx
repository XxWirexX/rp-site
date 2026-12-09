import { loginSchema, registerSchema } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError, fetchProviders, login, register } from './api';
import { Field, inputClass } from './Field';

const DISCORD_ERRORS: Record<string, string> = {
  denied: 'Connexion Discord annulée.',
  invalid_state: 'La connexion Discord a expiré, réessaie.',
  discord_unreachable: 'Discord ne répond pas, réessaie dans un instant.',
  email_taken:
    "Un compte Kataru utilise déjà l'email de ce Discord. Connecte-toi avec ton mot de passe, puis lie Discord depuis ton profil.",
  already_linked: 'Ce compte Discord est déjà lié à un autre joueur.',
};

const invalid = (fieldErrors: Record<string, string[] | undefined>) =>
  new ApiError(400, 'Données invalides', fieldErrors);

/** Formulaires de connexion et d'inscription, plus le bouton Discord. */
export function AuthPanel({ discordError }: { discordError: string | null }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [errors, setErrors] = useState<Record<string, string[] | undefined>>({});
  const queryClient = useQueryClient();
  const providers = useQuery({ queryKey: ['providers'], queryFn: fetchProviders });

  const mutation = useMutation({
    mutationFn: (form: Record<string, string>) => {
      // Même schéma Zod que l'API : on affiche les erreurs sans aller-retour serveur.
      if (mode === 'login') {
        const parsed = loginSchema.safeParse(form);
        if (!parsed.success) throw invalid(parsed.error.flatten().fieldErrors);
        return login(parsed.data);
      }
      const parsed = registerSchema.safeParse(form);
      if (!parsed.success) throw invalid(parsed.error.flatten().fieldErrors);
      return register(parsed.data);
    },
    onMutate: () => setErrors({}),
    onSuccess: (me) => queryClient.setQueryData(['me'], me),
    onError: (e) => e instanceof ApiError && setErrors(e.fieldErrors),
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    if (mode === 'register') form.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    mutation.mutate(form);
  }

  return (
    <section className="space-y-4 rounded-lg border border-stone-800 p-4">
      <div className="flex gap-2 text-sm">
        {(['login', 'register'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setErrors({});
              mutation.reset();
            }}
            className={`rounded px-3 py-1 ${mode === m ? 'bg-stone-700' : 'text-stone-400 hover:text-stone-200'}`}
          >
            {m === 'login' ? 'Connexion' : 'Inscription'}
          </button>
        ))}
      </div>

      {discordError && <p className="text-sm text-red-400">{DISCORD_ERRORS[discordError] ?? 'Échec de la connexion Discord.'}</p>}

      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <Field label="Email" errors={errors.email}>
          <input name="email" type="email" autoComplete="email" className={inputClass} />
        </Field>
        {mode === 'register' && (
          <Field label="Pseudo" errors={errors.username}>
            <input name="username" autoComplete="username" className={inputClass} />
          </Field>
        )}
        <Field label="Mot de passe" errors={errors.password}>
          <input
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            className={inputClass}
          />
        </Field>
        {mutation.isError && !(mutation.error instanceof ApiError && mutation.error.status === 400) && (
          <p className="text-sm text-red-400">{mutation.error.message}</p>
        )}
        <button
          disabled={mutation.isPending}
          className="w-full rounded bg-amber-600 py-2 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50"
        >
          {mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
        </button>
      </form>

      {providers.data?.discord && (
        <a
          href="/api/auth/discord"
          className="block w-full rounded bg-indigo-600 py-2 text-center font-semibold hover:bg-indigo-500"
        >
          Continuer avec Discord
        </a>
      )}
    </section>
  );
}
