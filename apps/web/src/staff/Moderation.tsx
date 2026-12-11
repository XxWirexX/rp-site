import { formatUntil, SANCTION_LABELS, type Report } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { createSanction, fetchReports, fetchSanctions, handleReport, liftSanction } from './api';

const when = (iso: string) =>
  new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Avertir ou suspendre un joueur, et voir son historique. */
export function SanctionBox({ userId, reportId, onDone }: { userId: string; reportId?: string; onDone?: () => void }) {
  const queryClient = useQueryClient();
  const history = useQuery({ queryKey: ['staff', 'sanctions', userId], queryFn: () => fetchSanctions(userId) });
  const [kind, setKind] = useState<'warning' | 'suspension'>('warning');
  const [reason, setReason] = useState('');
  const [days, setDays] = useState(3);
  const refresh = (list: Awaited<ReturnType<typeof fetchSanctions>>) => {
    queryClient.setQueryData(['staff', 'sanctions', userId], list);
    void queryClient.invalidateQueries({ queryKey: ['staff', 'members'] });
    void queryClient.invalidateQueries({ queryKey: ['staff', 'journal'] });
  };
  const create = useMutation({
    mutationFn: () => createSanction({ userId, kind, reason, days: kind === 'suspension' ? days : undefined, reportId }),
    onSuccess: (list) => {
      refresh(list);
      setReason('');
      onDone?.();
    },
  });
  const lift = useMutation({ mutationFn: liftSanction, onSuccess: refresh });

  return (
    <div className="space-y-2 rounded border border-stone-800 p-3 text-sm">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="rounded border border-stone-700 bg-stone-900 px-2 py-1">
          <option value="warning">Avertissement</option>
          <option value="suspension">Suspension</option>
        </select>
        {kind === 'suspension' && (
          <label className="flex items-center gap-1">
            <input type="number" min={1} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-16 rounded border border-stone-700 bg-stone-900 px-2 py-1" />
            jours
          </label>
        )}
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Raison (le joueur la verra)"
          className="min-w-48 flex-1 rounded border border-stone-700 bg-stone-900 px-2 py-1"
        />
        <button disabled={reason.trim().length < 3 || create.isPending} className="rounded bg-red-800 px-3 py-1 text-red-50 disabled:opacity-50">
          {kind === 'warning' ? 'Avertir' : 'Suspendre'}
        </button>
      </form>
      {kind === 'suspension' && <p className="text-xs text-stone-500">Suspendu, le joueur peut tout lire mais plus rien écrire dans cet univers.</p>}
      {(create.error ?? lift.error) && <p className="text-red-400">{(create.error ?? lift.error)!.message}</p>}
      {history.data && history.data.length > 0 && (
        <ul className="space-y-1 text-xs text-stone-400">
          {history.data.map((s) => (
            <li key={s.id}>
              <strong className={s.kind === 'suspension' ? 'text-red-300' : 'text-amber-300'}>{SANCTION_LABELS[s.kind]}</strong> le {when(s.createdAt)}
              {s.issuedBy && ` par ${s.issuedBy.displayName}`}
              {s.until && ` · jusqu’au ${formatUntil(s.until)}`}
              {s.liftedAt && ' · levée'} : {s.reason}
              {s.active && (
                <button onClick={() => lift.mutate(s.id)} className="ml-2 text-sky-400 hover:underline">
                  Lever
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReportItem({ report, onOpenScene }: { report: Report; onOpenScene: (scene: { id: string; locationId: string }) => void }) {
  const queryClient = useQueryClient();
  const [sanctioning, setSanctioning] = useState(false);
  const handle = useMutation({
    mutationFn: (action: 'delete_post' | 'dismiss') => handleReport(report.id, { action }),
    onSuccess: (list) => {
      queryClient.setQueryData(['staff', 'reports', 'open'], list);
      void queryClient.invalidateQueries({ queryKey: ['staff', 'reports', 'handled'] });
      void queryClient.invalidateQueries({ queryKey: ['staff', 'journal'] });
    },
  });
  const { post } = report;
  const open = report.status === 'open';

  return (
    <li className="space-y-2 rounded border border-stone-800 p-3 text-sm">
      <p className="text-xs text-stone-500">
        Signalé par {report.reporter?.displayName ?? 'compte supprimé'} le {when(report.createdAt)} dans{' '}
        <button onClick={() => onOpenScene({ id: post.sceneId, locationId: post.locationId })} className="underline hover:text-stone-300">
          « {post.sceneTitle} »
        </button>
      </p>
      <p className="text-red-200">« {report.reason} »</p>
      <blockquote className="border-l-2 border-stone-700 pl-3 text-stone-300">
        <p className="text-xs text-stone-500">
          {post.speaker ? `${post.speaker} · ` : ''}@{post.author?.username ?? '?'}
          {post.deleted && ' · supprimé'}
        </p>
        <p className="line-clamp-6 whitespace-pre-wrap">{post.body}</p>
      </blockquote>
      {open ? (
        <div className="flex flex-wrap gap-2">
          <button disabled={handle.isPending} onClick={() => handle.mutate('delete_post')} className="rounded bg-red-800 px-3 py-1 text-red-50">
            Supprimer le post
          </button>
          <button disabled={handle.isPending} onClick={() => handle.mutate('dismiss')} className="rounded border border-stone-700 px-3 py-1 hover:border-stone-500">
            Classer sans suite
          </button>
          {post.author && (
            <button onClick={() => setSanctioning(!sanctioning)} className="rounded border border-stone-700 px-3 py-1 hover:border-stone-500">
              Sanctionner @{post.author.username}
            </button>
          )}
        </div>
      ) : (
        <p className="text-xs text-stone-500">
          {report.status === 'resolved' ? 'Post supprimé' : 'Classé sans suite'}
          {report.handledBy && ` par ${report.handledBy.displayName}`}
          {report.note && ` : ${report.note}`}
        </p>
      )}
      {handle.isError && <p className="text-red-400">{handle.error.message}</p>}
      {sanctioning && post.author && <SanctionBox userId={post.author.id} reportId={report.id} onDone={() => setSanctioning(false)} />}
    </li>
  );
}

/** Les signalements : ceux à traiter, et l'historique. */
export function Reports({ onOpenScene }: { onOpenScene: (scene: { id: string; locationId: string }) => void }) {
  const [status, setStatus] = useState<'open' | 'handled'>('open');
  const reports = useQuery({ queryKey: ['staff', 'reports', status], queryFn: () => fetchReports(status) });
  return (
    <section className="space-y-3 rounded-lg border border-stone-800 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">
          Signalements {status === 'open' && reports.data?.length ? <span className="text-red-400">({reports.data.length})</span> : null}
        </h2>
        <div className="flex gap-1 text-sm">
          {(
            [
              ['open', 'À traiter'],
              ['handled', 'Traités'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} onClick={() => setStatus(id)} className={`rounded px-2 py-1 ${status === id ? 'bg-stone-800' : 'text-stone-400 hover:text-stone-200'}`}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {reports.isSuccess && reports.data.length === 0 && (
        <p className="text-sm text-stone-500">{status === 'open' ? 'Aucun signalement en attente.' : 'Aucun signalement traité.'}</p>
      )}
      <ul className="space-y-2">
        {reports.data?.map((r) => (
          <ReportItem key={r.id} report={r} onOpenScene={onOpenScene} />
        ))}
      </ul>
    </section>
  );
}
