import { COMMENT_KIND_LABELS } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { inputClass } from '../auth/Field';
import { fetchComments, postComment } from '../universe/api';

const when = (iso: string) =>
  new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Le fil d'une candidature : événements et échanges entre le joueur et le staff. */
export function CommentThread({ characterId }: { characterId: string }) {
  const queryClient = useQueryClient();
  const key = ['comments', characterId];
  const comments = useQuery({ queryKey: key, queryFn: () => fetchComments(characterId) });
  const [body, setBody] = useState('');

  const send = useMutation({
    mutationFn: () => postComment(characterId, body),
    onSuccess: (list) => {
      queryClient.setQueryData(key, list);
      setBody('');
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (body.trim()) send.mutate();
  }

  return (
    <section className="space-y-3 border-t border-stone-800 pt-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-stone-400">Suivi de la fiche</h3>
      <p className="text-xs text-stone-500">Visible seulement par le joueur du perso et le staff.</p>
      {comments.data?.length === 0 && <p className="text-sm text-stone-500">Aucun échange pour l’instant.</p>}
      <ol className="space-y-2">
        {comments.data?.map((c) => (
          <li key={c.id} className={c.kind === 'comment' ? 'rounded bg-stone-900 p-2' : 'text-sm text-stone-400'}>
            <p className="text-xs text-stone-500">
              <span className={c.byStaff ? 'text-amber-400' : 'text-stone-300'}>
                {c.author?.displayName ?? 'Compte supprimé'}
                {c.byStaff && ' (staff)'}
              </span>{' '}
              {c.kind !== 'comment' && COMMENT_KIND_LABELS[c.kind]} · {when(c.createdAt)}
            </p>
            {c.body && <p className="mt-1 whitespace-pre-wrap text-stone-200">{c.body}</p>}
          </li>
        ))}
      </ol>
      <form onSubmit={onSubmit} className="flex gap-2">
        <textarea
          rows={2}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Écrire un message…"
          className={inputClass}
        />
        <button disabled={send.isPending || !body.trim()} className="self-end rounded border border-stone-700 px-3 py-2 text-sm hover:border-stone-500 disabled:opacity-50">
          Envoyer
        </button>
      </form>
      {send.isError && <p className="text-sm text-red-400">{send.error.message}</p>}
    </section>
  );
}
