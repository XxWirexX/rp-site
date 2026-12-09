import { healthResponseSchema } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';

async function fetchHealth() {
  const res = await fetch('/api/health');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  // Le même schéma Zod que l'API : si le contrat change, ça casse ici, pas en silence.
  return healthResponseSchema.parse(await res.json());
}

export function App() {
  const health = useQuery({ queryKey: ['health'], queryFn: fetchHealth, refetchInterval: 10_000 });

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-6 p-8">
      <h1 className="text-5xl font-bold tracking-tight">Kataru</h1>
      <p className="text-stone-400">La plateforme de RP textuel, pour tous les univers.</p>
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
