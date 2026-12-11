import { healthResponseSchema } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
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

/** Bandeau affiché seulement si l'API ou la base ne répondent plus. */
function ServerDown() {
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth, refetchInterval: 15_000, retry: 1 });
  const down = health.isError ? `API injoignable (${health.error.message})` : health.data?.database === 'down' ? 'La base de données ne répond pas' : null;
  if (!down) return null;
  return <p className="bg-red-950 px-4 py-2 text-center text-sm text-red-200">{down}. Réessaie dans un instant.</p>;
}

/** Hors univers (connexion, choix d'univers) : la page de présentation, étroite et centrée. */
function Landing({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col gap-6 p-4 pt-10 sm:p-8 sm:pt-16">
      <h1 className="text-5xl font-bold tracking-tight">Kataru</h1>
      <p className="text-stone-400">La plateforme de RP textuel, pour tous les univers.</p>
      {children}
    </main>
  );
}

/** Connecté : d'abord choisir un univers, puis y jouer. Changer d'univers remonte tout le Shell. */
function Universes({ me }: { me: Me }) {
  const { slug, choose } = useCurrentUniverse();
  if (!slug)
    return (
      <Landing>
        <UniversesPanel onEnter={choose} />
      </Landing>
    );
  return <Shell key={slug} me={me} onSwitch={() => choose(null)} />;
}

export function App() {
  const me = useQuery({ queryKey: ['me'], queryFn: fetchMe });
  const discordError = useDiscordReturn();

  return (
    <>
      <ServerDown />
      {me.data ? <Universes me={me.data} /> : me.isSuccess && <Landing><AuthPanel discordError={discordError} /></Landing>}
    </>
  );
}
