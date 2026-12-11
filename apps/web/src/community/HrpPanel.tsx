import { hrpForViewer, ROLE_LABELS, type HrpChannel, type HrpMessage, type HrpMessagePage } from '@kataru/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { inputClass } from '../auth/Field';
import { getSocket } from '../realtime/socket';
import { RichText } from '../scenes/RichText';
import { createChannel, deleteChannel, deleteMessage, editMessage, fetchChannels, fetchMessages, markChannelRead, postMessage } from './api';

const when = (iso: string) =>
  new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Pages = InfiniteData<HrpMessagePage, string | undefined>;

/** Remplace ou ajoute un message dans le cache (la page 0 est la plus récente). */
function upsert(data: Pages | undefined, m: HrpMessage): Pages | undefined {
  if (!data) return data;
  let found = false;
  const pages = data.pages.map((p) => ({ ...p, messages: p.messages.map((x) => (x.id === m.id ? ((found = true), m) : x)) }));
  if (!found && pages[0]) pages[0] = { ...pages[0], messages: [...pages[0].messages, m] };
  return { ...data, pages };
}

/**
 * Les salons HRP reçus en direct : le message arrive dans le salon ouvert,
 * sinon le compteur de non-lus est rechargé. Branché une fois, dans le Shell.
 */
export function useHrpRealtime(meId: string, isStaff: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const socket = getSocket();
    const onMessage = (m: HrpMessage) => {
      const key = ['hrp', 'messages', m.channelId];
      if (queryClient.getQueryData(key)) queryClient.setQueryData<Pages>(key, (d) => upsert(d, hrpForViewer(m, meId, isStaff)));
      if (m.author?.id !== meId) void queryClient.invalidateQueries({ queryKey: ['hrp', 'channels'] });
    };
    socket.on('hrp:message', onMessage);
    return () => {
      socket.off('hrp:message', onMessage);
    };
  }, [queryClient, meId, isStaff]);
}

function MessageItem({ m, onChange }: { m: HrpMessage; onChange: (m: HrpMessage) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.body);
  const save = useMutation({ mutationFn: () => editMessage(m.channelId, m.id, draft), onSuccess: (x) => (onChange(x), setEditing(false)) });
  const remove = useMutation({ mutationFn: () => deleteMessage(m.channelId, m.id), onSuccess: onChange });
  if (m.deleted) return <li className="px-3 py-1 text-sm italic text-stone-600">Message supprimé.</li>;
  return (
    <li className="group rounded px-3 py-2 hover:bg-stone-900/40">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="font-semibold">{m.author?.displayName ?? 'Compte supprimé'}</span>
        {m.authorRole && m.authorRole !== 'player' && (
          <span className="rounded bg-amber-950 px-1 text-[10px] uppercase text-amber-400">{ROLE_LABELS[m.authorRole]}</span>
        )}
        <span className="text-xs text-stone-500">
          {when(m.createdAt)}
          {m.editedAt && ' (modifié)'}
        </span>
        {!editing && (m.canEdit || m.canDelete) && (
          <span className="ml-auto flex gap-2 text-xs text-stone-500 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
            {m.canEdit && (
              <button onClick={() => (setDraft(m.body), setEditing(true))} className="hover:text-stone-200">
                Modifier
              </button>
            )}
            {m.canDelete && (
              <button onClick={() => window.confirm('Supprimer ce message ?') && remove.mutate()} className="hover:text-red-300">
                Supprimer
              </button>
            )}
          </span>
        )}
      </div>
      {editing ? (
        <div className="mt-1 space-y-2">
          <textarea rows={3} value={draft} onChange={(e) => setDraft(e.target.value)} className={inputClass} />
          <div className="flex gap-2 text-sm">
            <button disabled={!draft.trim() || save.isPending} onClick={() => save.mutate()} className="rounded bg-amber-600 px-3 py-1 font-semibold text-stone-950 disabled:opacity-50">
              Enregistrer
            </button>
            <button onClick={() => setEditing(false)} className="rounded border border-stone-700 px-3 py-1">
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <RichText text={m.body} plain />
      )}
      {(save.error ?? remove.error) && <p className="text-sm text-red-400">{(save.error ?? remove.error)!.message}</p>}
    </li>
  );
}

function Channel({ channel }: { channel: HrpChannel }) {
  const queryClient = useQueryClient();
  const key = ['hrp', 'messages', channel.id];
  const messages = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fetchMessages(channel.id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?.id : undefined),
  });
  const list = (messages.data?.pages ?? []).toReversed().flatMap((p) => p.messages);
  const onChange = (m: HrpMessage) => queryClient.setQueryData<Pages>(key, (d) => upsert(d, m));
  const draftKey = `kataru:hrp:${channel.id}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) ?? '');
  useEffect(() => {
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  }, [draftKey, text]);

  // Ouvert = lu ; et relu à chaque nouveau message tant qu'il reste affiché.
  const count = list.length;
  useEffect(() => {
    void markChannelRead(channel.id).then(() => queryClient.invalidateQueries({ queryKey: ['hrp', 'channels'] }));
  }, [channel.id, count, queryClient]);

  const send = useMutation({
    mutationFn: () => postMessage(channel.id, text),
    onSuccess: (m) => {
      setText('');
      onChange(m);
    },
  });
  function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (text.trim() && !send.isPending) send.mutate();
  }

  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-stone-800 p-4">
      <header>
        <h2 className="text-xl font-semibold"># {channel.name}</h2>
        {channel.description && <p className="text-sm text-stone-400">{channel.description}</p>}
      </header>
      {messages.hasNextPage && (
        <button onClick={() => messages.fetchNextPage()} className="text-sm text-stone-400 hover:text-stone-200">
          Messages précédents
        </button>
      )}
      {messages.isSuccess && list.length === 0 && <p className="py-6 text-center text-sm text-stone-500">Rien pour l’instant. Lance la discussion !</p>}
      <ol className="space-y-1">
        {list.map((m) => (
          <MessageItem key={m.id} m={m} onChange={onChange} />
        ))}
      </ol>
      {channel.canWrite ? (
        <form onSubmit={onSubmit} className="space-y-2">
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onSubmit()}
            placeholder={channel.kind === 'announcements' ? 'Une annonce pour tous les membres (ils seront notifiés)…' : 'Message hors RP…'}
            className={inputClass}
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-stone-500">Ctrl+Entrée pour envoyer</p>
            <button disabled={!text.trim() || send.isPending} className="rounded bg-amber-600 px-4 py-1 font-semibold text-stone-950 disabled:opacity-50">
              Envoyer
            </button>
          </div>
          {send.isError && <p className="text-sm text-red-400">{send.error.message}</p>}
        </form>
      ) : (
        <p className="rounded border border-stone-800 p-3 text-sm text-stone-500">Seul le staff écrit dans ce salon.</p>
      )}
    </section>
  );
}

function NewChannel({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [announcements, setAnnouncements] = useState(false);
  const create = useMutation({
    mutationFn: () => createChannel({ name, kind: announcements ? 'announcements' : 'discussion' }),
    onSuccess: (list) => {
      queryClient.setQueryData(['hrp', 'channels'], list);
      onDone();
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
      className="space-y-2 px-2 text-sm"
    >
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Nom du salon" className={inputClass} />
      <label className="flex items-center gap-2 text-stone-400">
        <input type="checkbox" checked={announcements} onChange={(e) => setAnnouncements(e.target.checked)} />
        Annonces (seul le staff écrit)
      </label>
      <div className="flex gap-2">
        <button disabled={!name.trim()} className="rounded bg-amber-600 px-3 py-1 font-semibold text-stone-950 disabled:opacity-50">
          Créer
        </button>
        <button type="button" onClick={onDone} className="text-stone-400">
          Annuler
        </button>
      </div>
      {create.isError && <p className="text-red-400">{create.error.message}</p>}
    </form>
  );
}

/** L'onglet HRP : la liste des salons à gauche, le salon ouvert à droite. */
export function HrpPanel({ channelId, isStaff, onSelect }: { channelId?: string; isStaff: boolean; onSelect: (id: string) => void }) {
  const queryClient = useQueryClient();
  const channels = useQuery({ queryKey: ['hrp', 'channels'], queryFn: fetchChannels });
  const [creating, setCreating] = useState(false);
  const remove = useMutation({ mutationFn: deleteChannel, onSuccess: (list) => queryClient.setQueryData(['hrp', 'channels'], list) });
  const list = channels.data ?? [];
  const current = list.find((c) => c.id === channelId) ?? list[0];

  return (
    <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
      <aside className="space-y-1 rounded-lg border border-stone-800 p-2">
        <h2 className="px-2 text-sm font-semibold uppercase tracking-wide text-stone-400">Salons HRP</h2>
        <ul>
          {list.map((c) => (
            <li key={c.id} className="group flex items-center">
              <button
                onClick={() => onSelect(c.id)}
                className={`flex flex-1 items-center justify-between rounded px-2 py-1 text-left text-sm ${current?.id === c.id ? 'bg-stone-800 text-stone-100' : 'text-stone-300 hover:bg-stone-900'}`}
              >
                <span className={`truncate ${c.unread ? 'font-semibold text-stone-100' : ''}`}>
                  {c.kind === 'announcements' ? '📢' : '#'} {c.name}
                </span>
                {c.unread > 0 && <span className="ml-2 rounded bg-amber-600 px-1.5 text-xs text-stone-950">{c.unread}</span>}
              </button>
              {isStaff && (
                <button
                  onClick={() => window.confirm(`Supprimer le salon ${c.name} et tous ses messages ?`) && remove.mutate(c.id)}
                  className="px-1 text-xs text-stone-600 opacity-0 hover:text-red-300 group-hover:opacity-100"
                  title="Supprimer le salon"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
        {remove.isError && <p className="px-2 text-sm text-red-400">{remove.error.message}</p>}
        {isStaff &&
          (creating ? (
            <NewChannel onDone={() => setCreating(false)} />
          ) : (
            <button onClick={() => setCreating(true)} className="w-full rounded px-2 py-1 text-left text-sm text-amber-400 hover:bg-stone-900">
              + Nouveau salon
            </button>
          ))}
      </aside>
      {current ? <Channel key={current.id} channel={current} /> : <p className="text-stone-500">{channels.isPending ? 'Chargement…' : ''}</p>}
    </div>
  );
}
