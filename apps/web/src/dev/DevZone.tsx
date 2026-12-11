import type { DevResetResult, DevStatus } from '@kataru/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { request } from '../auth/api';

const CONFIRM = 'RESET';

/**
 * Zone de dev (onglet Profil) : remet mon profil à zéro pour retester
 * l'accueil comme un nouveau joueur. N'apparaît que si l'API a DEV_TOOLS=true.
 * À retirer avec apps/api/src/dev avant l'ouverture publique.
 */
export function DevZone() {
  const status = useQuery({ queryKey: ['dev'], queryFn: async () => (await request('/dev')) as DevStatus });
  const [typed, setTyped] = useState('');

  const reset = useMutation({
    mutationFn: async () => (await request('/dev/reset-me', { method: 'POST' })) as DevResetResult,
    onSuccess: () => {
      // Brouillons de posts, « Premiers pas » masqué… : tout ce que le navigateur a retenu.
      for (const key of Object.keys(localStorage)) if (key.startsWith('kataru:')) localStorage.removeItem(key);
      // Rechargement complet : caches, onglet courant et socket repartent de zéro.
      window.location.reload();
    },
  });

  if (!status.data?.enabled) return null;

  return (
    <section className="space-y-3 rounded-lg border border-red-900/60 bg-red-950/20 p-4">
      <header>
        <h2 className="font-semibold text-red-300">Zone de dev</h2>
        <p className="text-sm text-stone-400">
          Remet ton profil à zéro pour retester Kataru comme un nouveau joueur : tes persos, leurs fiches et
          commentaires, tes posts, tes notifications et les scènes que tu as ouvertes (si personne d’autre n’y a écrit) sont effacés.
          Ton compte, ton rôle dans l’univers, le modèle de fiche et les lieux sont gardés.
        </p>
      </header>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={`Tape ${CONFIRM} pour confirmer`}
          className="rounded border border-stone-700 bg-stone-900 px-3 py-1.5 text-sm"
        />
        <button
          disabled={typed !== CONFIRM || reset.isPending}
          onClick={() => reset.mutate()}
          className="rounded bg-red-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-red-600 disabled:opacity-40"
        >
          {reset.isPending ? 'Remise à zéro…' : 'Remettre mon profil à zéro'}
        </button>
      </div>
      {reset.isError && <p className="text-sm text-red-400">{reset.error.message}</p>}
    </section>
  );
}
