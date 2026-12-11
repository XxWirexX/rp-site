import { formatUntil, ROLE_LABELS, staffActionText, UNIVERSE_ROLES, type Member, type UniverseRole } from '@kataru/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchJournal, fetchMembers, setMemberRole } from './api';
import { Reports, SanctionBox } from './Moderation';

const when = (iso: string) =>
  new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const ROLE_HELP: Record<UniverseRole, string> = {
  player: 'joue ses persos',
  mj: 'valide les fiches, gère les lieux et les scènes, écrit en narrateur et en PNJ',
  admin: 'tout ce que fait un MJ, plus les réglages de l’univers et les rôles',
};

/** Les membres de l'univers et leur rôle. L'admin peut le changer. */
function Members({ isAdmin, meId }: { isAdmin: boolean; meId: string }) {
  const queryClient = useQueryClient();
  const members = useQuery({ queryKey: ['staff', 'members'], queryFn: fetchMembers });
  const [filter, setFilter] = useState('');
  const [sanctioning, setSanctioning] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: UniverseRole }) => setMemberRole(userId, role),
    onSuccess: (list) => {
      queryClient.setQueryData(['staff', 'members'], list);
      void queryClient.invalidateQueries({ queryKey: ['staff', 'journal'] });
      void queryClient.invalidateQueries({ queryKey: ['universe'] });
    },
  });
  const q = filter.trim().toLowerCase();
  const list = (members.data ?? []).filter(
    (m: Member) => !q || m.user.username.toLowerCase().includes(q) || m.user.displayName.toLowerCase().includes(q) || m.characters.some((c) => c.toLowerCase().includes(q)),
  );

  return (
    <section className="space-y-3 rounded-lg border border-stone-800 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Membres {members.data && <span className="text-stone-500">({members.data.length})</span>}</h2>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Chercher un joueur ou un perso…"
          className="rounded border border-stone-700 bg-stone-900 px-2 py-1 text-sm"
        />
      </header>
      <ul className="text-xs text-stone-500">
        {UNIVERSE_ROLES.map((r) => (
          <li key={r}>
            <strong className="text-stone-400">{ROLE_LABELS[r]}</strong> : {ROLE_HELP[r]}
          </li>
        ))}
      </ul>
      {change.isError && <p className="text-sm text-red-400">{change.error.message}</p>}
      <ul className="divide-y divide-stone-800">
        {list.map((m) => (
          <li key={m.user.id} className="flex flex-wrap items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {m.user.displayName} <span className="text-sm text-stone-500">@{m.user.username}</span>
                {m.suspendedUntil && <span className="ml-2 text-xs text-red-400">suspendu jusqu’au {formatUntil(m.suspendedUntil)}</span>}
                {m.warnings > 0 && (
                  <span className="ml-2 text-xs text-amber-400">
                    {m.warnings} avertissement{m.warnings > 1 ? 's' : ''}
                  </span>
                )}
              </p>
              <p className="truncate text-xs text-stone-500">
                {m.characters.length ? m.characters.join(', ') : 'aucun perso'} · arrivé le {when(m.joinedAt)}
              </p>
            </div>
            {isAdmin ? (
              <select
                value={m.role}
                disabled={change.isPending}
                onChange={(e) => {
                  const role = e.target.value as UniverseRole;
                  const self = m.user.id === meId && role !== 'admin';
                  if (!self || window.confirm('Tu vas perdre tes droits d’admin sur cet univers. Continuer ?')) change.mutate({ userId: m.user.id, role });
                }}
                className="rounded border border-stone-700 bg-stone-900 px-2 py-1 text-sm"
              >
                {UNIVERSE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            ) : (
              <span className={`text-sm ${m.role === 'player' ? 'text-stone-400' : 'text-amber-400'}`}>{ROLE_LABELS[m.role]}</span>
            )}
            {m.role === 'player' && m.user.id !== meId && (
              <button onClick={() => setSanctioning(sanctioning === m.user.id ? null : m.user.id)} className="text-xs text-stone-400 hover:text-red-300">
                Sanctions
              </button>
            )}
            {sanctioning === m.user.id && (
              <div className="w-full">
                <SanctionBox userId={m.user.id} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Le journal du staff : qui a fait quoi, du plus récent au plus ancien. */
function Journal() {
  const journal = useInfiniteQuery({
    queryKey: ['staff', 'journal'],
    queryFn: ({ pageParam }) => fetchJournal(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.length === 50 ? last.at(-1)!.id : undefined),
  });
  const entries = journal.data?.pages.flat() ?? [];
  return (
    <section className="space-y-3 rounded-lg border border-stone-800 p-4">
      <h2 className="text-lg font-semibold">Journal du staff</h2>
      <p className="text-xs text-stone-500">Chaque décision du staff y est gardée : validations de fiches, rôles, lieux, posts supprimés…</p>
      {journal.isSuccess && entries.length === 0 && <p className="text-sm text-stone-500">Rien pour l’instant.</p>}
      <ol className="space-y-1 text-sm">
        {entries.map((a) => (
          <li key={a.id} className="flex gap-2">
            <span className="shrink-0 text-xs text-stone-500">{when(a.createdAt)}</span>
            <span>
              <strong>{a.actor?.displayName ?? 'Compte supprimé'}</strong> {staffActionText(a)}
              {typeof a.detail.excerpt === 'string' && <span className="block truncate text-xs text-stone-500">« {a.detail.excerpt} »</span>}
            </span>
          </li>
        ))}
      </ol>
      {journal.hasNextPage && (
        <button onClick={() => journal.fetchNextPage()} className="text-sm text-stone-400 hover:text-stone-200">
          Plus ancien…
        </button>
      )}
    </section>
  );
}

/** L'onglet Staff (MJ et admin). */
export function StaffPanel({ isAdmin, meId, onOpenScene }: { isAdmin: boolean; meId: string; onOpenScene: (scene: { id: string; locationId: string }) => void }) {
  return (
    <div className="space-y-4">
      <Reports onOpenScene={onOpenScene} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Members isAdmin={isAdmin} meId={meId} />
        <Journal />
      </div>
    </div>
  );
}
