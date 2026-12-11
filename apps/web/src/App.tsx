import { healthResponseSchema } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchMe } from './auth/api';
import { AuthPanel } from './auth/AuthPanel';
import type { Me } from '@kataru/shared';
import { useCurrentUniverse } from './universe/current';
import { Shell } from './universe/Shell';
import { UniversesPanel } from './universe/UniversesPanel';

/** Lit puis retire de l'URL le résultat du retour Discord (?auth=ok ou ?auth_error=…). */
function useDiscordReturn() {
  const [error] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get('auth_error');
    if (params.has('auth') || value) window.history.replaceState(null, '', window.location.pathname);
    return value;
  });
  return error;
}

async function fetchHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  // Le même schéma Zod que l'API : si le contrat change, ça casse ici, pas en silence.
  return healthResponseSchema.parse(await res.json());
}

/** Connecté : d'abord choisir un univers, puis y jouer. Changer d'univers remonte tout le Shell. */
function Universes({ me }: { me: Me }) {
  const { slug, choose } = useCurrentUniverse();
  if (!slug) return <UniversesPanel onEnter={choose} />;
  return <Shell key={slug} me={me} onSwitch={() => choose(null)} />;
}

export function App() {
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth, refetchInterval: 10_000 });
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const discordError = useDiscordReturn();

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-4 pt-10 sm:p-8 sm:pt-16">
      <h1 className="text-5xl font-bold tracking-tight">Kataru</h1>
      <p className="text-stone-400">La plateforme de RP textuel, pour tous les univers.</p>
      {me.data ? <Universes me={me.data} /> : me.isSuccess && <AuthPanel discordError={discordError} />}
      <section className="rounded-lg border border-stone-800 p-4 text-sm">
        <h2 className="mb-2 font-semibold">État du serveur</h2>
        {health.isPending && <p>Connexion à l'API…</p>}
        {health.isError && <p className="text-red-400">API injoignable ({health.error.message})</p>}
        {health.data && (
          <ul className="space-y-1">
            <li>API : <span className="text-emerald-400">{health.data.status}</span></li>
            <li>
              Base de données :{' '}
              <span className={health.data.database === 'up' ? 'text-emerald-400' : 'text-red-400'}>
                {health.data.database}
              </span>
            </li>
          </ul>
        )}
      </section>
    </main>
  );
}
