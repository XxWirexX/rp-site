import type { Post } from '@kataru/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { inputClass } from '../auth/Field';
import { CharacterAvatar } from '../characters/CharacterAvatar';
import { deletePost, fetchRevisions, reportPost, updatePost } from './api';
import { RichText } from './RichText';

const when = (iso: string) =>
  new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function Revisions({ post }: { post: Post }) {
  const revisions = useQuery({ queryKey: ['revisions', post.id], queryFn: () => fetchRevisions(post.sceneId, post.id) });
  return (
    <div className="mt-2 space-y-2 rounded border border-stone-800 p-2 text-sm">
      <p className="text-xs uppercase tracking-wide text-stone-500">Versions précédentes</p>
      {revisions.data?.map((r, i) => (
        <div key={i} className="border-l-2 border-stone-700 pl-2">
          <p className="text-xs text-stone-500">remplacée le {when(r.replacedAt)}</p>
          <p className="whitespace-pre-wrap text-stone-400">{r.body}</p>
        </div>
      ))}
    </div>
  );
}

/** Signaler un post au staff : une raison courte, envoyée discrètement. */
function ReportForm({ post, onClose }: { post: Post; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const send = useMutation({ mutationFn: () => reportPost(post.sceneId, post.id, reason) });
  if (send.isSuccess) {
    return (
      <p className="mt-2 w-full text-sm text-emerald-400">
        Merci, le staff a été prévenu.{' '}
        <button onClick={onClose} className="text-stone-500 underline">
          Fermer
        </button>
      </p>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
      className="mt-2 flex w-full flex-wrap items-center gap-2 text-sm"
    >
      <input
        autoFocus
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        placeholder="Qu’est-ce qui pose problème ? (seul le staff le verra)"
        className="min-w-64 flex-1 rounded border border-stone-700 bg-stone-900 px-2 py-1"
      />
      <button disabled={reason.trim().length < 3 || send.isPending} className="rounded bg-red-800 px-3 py-1 text-red-50 disabled:opacity-50">
        Signaler
      </button>
      <button type="button" onClick={onClose} className="text-stone-500 hover:text-stone-300">
        Annuler
      </button>
      {send.isError && <p className="w-full text-red-400">{send.error.message}</p>}
    </form>
  );
}

/** Un post : en jeu (avatar et nom du perso), jet de dés, ou message HRP. */
export function PostItem({ post, onChange, canReport = false }: { post: Post; onChange: (p: Post) => void; canReport?: boolean }) {
  const [reporting, setReporting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [history, setHistory] = useState(false);
  const save = useMutation({
    mutationFn: () => updatePost(post.sceneId, post.id, draft),
    onSuccess: (p) => {
      onChange(p);
      setEditing(false);
    },
  });
  const remove = useMutation({ mutationFn: () => deletePost(post.sceneId, post.id), onSuccess: onChange });

  const who = post.character ?? null;
  const name = who?.name ?? post.author?.displayName ?? 'Compte supprimé';
  const meta = (
    <span className="text-xs text-stone-500">
      {post.kind !== 'ooc' && post.author && `@${post.author.username} · `}
      {when(post.createdAt)}
      {post.editedAt && (
        <button onClick={() => setHistory(!history)} className="ml-1 underline decoration-dotted" title="Voir l’historique">
          (modifié)
        </button>
      )}
    </span>
  );
  const actions = !editing && (post.canEdit || post.canDelete || canReport) && (
    <span className="ml-auto flex gap-2 text-xs text-stone-500 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
      {post.canEdit && (
        <button onClick={() => { setDraft(post.body); setEditing(true); }} className="hover:text-stone-200">
          Modifier
        </button>
      )}
      {post.canDelete && (
        <button onClick={() => window.confirm('Supprimer ce post ?') && remove.mutate()} className="hover:text-red-300">
          Supprimer
        </button>
      )}
      {canReport && !post.deleted && (
        <button onClick={() => setReporting(true)} className="hover:text-red-300" title="Signaler ce post au staff">
          Signaler
        </button>
      )}
    </span>
  );

  if (post.deleted) {
    return <li className="px-3 py-1 text-sm italic text-stone-600">Post supprimé.</li>;
  }

  if (post.kind === 'roll' && post.roll) {
    const { roll } = post;
    return (
      <li className="group flex flex-wrap items-center gap-3 rounded border border-stone-800 bg-stone-900/50 px-3 py-2 text-sm">
        <span aria-hidden>🎲</span>
        <span>
          <span className="font-semibold" style={who?.color ? { color: who.color } : undefined}>{name}</span>
          {post.body && <span className="text-stone-400"> · {post.body}</span>} : {roll.formula} → [{roll.rolls.join(', ')}]
          {roll.modifier !== 0 && ` ${roll.modifier > 0 ? '+' : '−'} ${Math.abs(roll.modifier)}`} ={' '}
          <strong className="text-lg text-amber-300">{roll.total}</strong>
        </span>
        {meta}
        {actions}
        {reporting && <ReportForm post={post} onClose={() => setReporting(false)} />}
      </li>
    );
  }

  // Le narrateur : un encart à part, sans avatar. Un PNJ : comme un perso, avec un badge.
  if (post.kind === 'narration' && !post.npcName && !editing) {
    return (
      <li className="group rounded border-l-2 border-amber-700/70 bg-amber-950/10 px-4 py-2">
        <div className="mb-1 flex flex-wrap items-baseline gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-amber-500/90">Narrateur</span>
          {meta}
          {actions}
        </div>
        <div className="max-w-[70ch]"><RichText text={post.body} mentions={post.mentions} /></div>
        {history && <Revisions post={post} />}
        {reporting && <ReportForm post={post} onClose={() => setReporting(false)} />}
        {remove.isError && <p className="text-sm text-red-400">{remove.error.message}</p>}
      </li>
    );
  }

  return (
    <li className="group flex gap-3 rounded px-3 py-2 hover:bg-stone-900/40">
      {post.kind === 'ic' && who ? (
        <CharacterAvatar character={who} size="h-10 w-10" />
      ) : post.kind === 'narration' ? (
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-950 text-xs text-amber-400">PNJ</div>
      ) : (
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-stone-800 text-xs text-stone-400">HRP</div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-semibold" style={who?.color ? { color: who.color } : undefined}>
            {post.kind === 'narration' ? (post.npcName ?? 'Narrateur') : post.kind === 'ic' && !who ? 'Perso supprimé' : name}
          </span>
          {post.kind === 'narration' && <span className="rounded bg-amber-950 px-1 text-[10px] uppercase text-amber-400">PNJ · {post.author?.displayName ?? 'staff'}</span>}
          {meta}
          {actions}
        </div>
        {editing ? (
          <div className="mt-1 space-y-2">
            <textarea rows={Math.min(12, draft.split('\n').length + 2)} value={draft} onChange={(e) => setDraft(e.target.value)} className={inputClass} />
            {save.isError && <p className="text-sm text-red-400">{save.error.message}</p>}
            <div className="flex gap-2 text-sm">
              <button disabled={save.isPending || !draft.trim()} onClick={() => save.mutate()} className="rounded bg-amber-600 px-3 py-1 font-semibold text-stone-950 disabled:opacity-50">
                Enregistrer
              </button>
              <button onClick={() => setEditing(false)} className="rounded border border-stone-700 px-3 py-1">
                Annuler
              </button>
            </div>
          </div>
        ) : post.kind === 'ic' || post.kind === 'narration' ? (
          <div className="max-w-[70ch]"><RichText text={post.body} color={who?.color} mentions={post.mentions} /></div>
        ) : (
          <RichText text={post.body} plain mentions={post.mentions} />
        )}
        {history && <Revisions post={post} />}
        {reporting && <ReportForm post={post} onClose={() => setReporting(false)} />}
        {remove.isError && <p className="text-sm text-red-400">{remove.error.message}</p>}
      </div>
    </li>
  );
}
