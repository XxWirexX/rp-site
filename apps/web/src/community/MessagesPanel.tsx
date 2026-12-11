import { dmForViewer, dmTitle, type DmConversation, type DmMessage, type DmMessagePage } from '@kataru/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { inputClass } from '../auth/Field';
import { getSocket } from '../realtime/socket';
import { RichText } from '../scenes/RichText';
import {
  deleteDm,
  editDm,
  fetchContacts,
  fetchConversations,
  fetchDms,
  leaveConversation,
  markConversationRead,
  postDm,
  startConversation,
} from './api';

const when = (iso: string) =>
  new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

type Pages = InfiniteData<DmMessagePage, string | undefined>;
const CONVERSATIONS = ['dm', 'conversations'];

function upsert(data: Pages | undefined, m: DmMessage): Pages | undefined {
  if (!data) return data;
  let found = false;
  const pages = data.pages.map((p) => ({ ...p, messages: p.messages.map((x) => (x.id === m.id ? ((found = true), m) : x)) }));
  if (!found && pages[0]) pages[0] = { ...pages[0], messages: [...pages[0].messages, m] };
  return { ...data, pages };
}

/** Les messages privés reçus en direct. Branché une fois, dans le Shell. */
export function useDmRealtime(meId: string) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const socket = getSocket();
    const onMessage = (m: DmMessage) => {
      const key = ['dm', 'messages', m.conversationId];
      if (queryClient.getQueryData(key)) queryClient.setQueryData<Pages>(key, (d) => upsert(d, dmForViewer(m, meId)));
      // La liste (ordre, extrait, non-lus) est recalculée par le serveur.
      void queryClient.invalidateQueries({ queryKey: CONVERSATIONS });
    };
    socket.on('dm:message', onMessage);
    return () => {
      socket.off('dm:message', onMessage);
    };
  }, [queryClient, meId]);
}

function Message({ m, onChange }: { m: DmMessage; onChange: (m: DmMessage) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(m.body);
  const save = useMutation({ mutationFn: () => editDm(m.conversationId, m.id, draft), onSuccess: (x) => (onChange(x), setEditing(false)) });
  const remove = useMutation({ mutationFn: () => deleteDm(m.conversationId, m.id), onSuccess: onChange });
  if (m.deleted) return <li className={`text-sm italic text-stone-600 ${m.mine ? 'text-right' : ''}`}>Message supprimé.</li>;
  return (
    <li className={`group flex flex-col ${m.mine ? 'items-end' : 'items-start'}`}>
      <div className={`max-w-[85%] rounded-lg px-3 py-2 ${m.mine ? 'bg-amber-950/60' : 'bg-stone-900'}`}>
        {editing ? (
          <div className="w-72 max-w-full space-y-2">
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
      </div>
      <div className="mt-0.5 flex gap-2 px-1 text-xs text-stone-500">
        {!m.mine && <span className="font-semibold text-stone-400">{m.author?.displayName ?? 'Compte supprimé'}</span>}
        <span>
          {when(m.createdAt)}
          {m.editedAt && ' (modifié)'}
        </span>
        {m.mine && !editing && (
          <span className="flex gap-2 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
            <button onClick={() => (setDraft(m.body), setEditing(true))} className="hover:text-stone-200">
              Modifier
            </button>
            <button onClick={() => window.confirm('Supprimer ce message ?') && remove.mutate()} className="hover:text-red-300">
              Supprimer
            </button>
          </span>
        )}
      </div>
      {(save.error ?? remove.error) && <p className="text-sm text-red-400">{(save.error ?? remove.error)!.message}</p>}
    </li>
  );
}

function Conversation({ conversation, onLeft }: { conversation: DmConversation; onLeft: () => void }) {
  const queryClient = useQueryClient();
  const key = ['dm', 'messages', conversation.id];
  const messages = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fetchDms(conversation.id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.hasMore ? last.messages[0]?.id : undefined),
  });
  const list = (messages.data?.pages ?? []).toReversed().flatMap((p) => p.messages);
  const onChange = (m: DmMessage) => queryClient.setQueryData<Pages>(key, (d) => upsert(d, m));
  const draftKey = `kataru:dm:${conversation.id}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) ?? '');
  useEffect(() => {
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  }, [draftKey, text]);

  const count = list.length;
  useEffect(() => {
    void markConversationRead(conversation.id).then(() => queryClient.invalidateQueries({ queryKey: CONVERSATIONS }));
  }, [conversation.id, count, queryClient]);

  const send = useMutation({
    mutationFn: () => postDm(conversation.id, text),
    onSuccess: (m) => {
      setText('');
      onChange(m);
      void queryClient.invalidateQueries({ queryKey: CONVERSATIONS });
    },
  });
  const leave = useMutation({
    mutationFn: () => leaveConversation(conversation.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: CONVERSATIONS });
      onLeft();
    },
  });
  function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (text.trim() && !send.isPending) send.mutate();
  }
  const isGroup = conversation.title !== null || conversation.others.length > 1;

  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-stone-800 p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">{dmTitle(conversation)}</h2>
          {isGroup && <p className="text-sm text-stone-400">Avec {conversation.others.map((o) => `@${o.username}`).join(', ') || 'personne'}</p>}
        </div>
        {isGroup && (
          <button
            onClick={() => window.confirm('Quitter ce groupe ? Tu ne verras plus ses messages.') && leave.mutate()}
            className="text-sm text-stone-500 hover:text-red-300"
          >
            Quitter le groupe
          </button>
        )}
      </header>
      {messages.hasNextPage && (
        <button onClick={() => messages.fetchNextPage()} className="text-sm text-stone-400 hover:text-stone-200">
          Messages précédents
        </button>
      )}
      <ol className="space-y-2">
        {list.map((m) => (
          <Message key={m.id} m={m} onChange={onChange} />
        ))}
      </ol>
      <form onSubmit={onSubmit} className="space-y-2">
        <textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onSubmit()}
          placeholder="Message privé…"
          className={inputClass}
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-stone-500">Ctrl+Entrée pour envoyer · le staff ne lit pas tes messages privés</p>
          <button disabled={!text.trim() || send.isPending} className="rounded bg-amber-600 px-4 py-1 font-semibold text-stone-950 disabled:opacity-50">
            Envoyer
          </button>
        </div>
        {send.isError && <p className="text-sm text-red-400">{send.error.message}</p>}
      </form>
    </section>
  );
}

function NewConversation({ initialTo, onStarted }: { initialTo?: string; onStarted: (id: string) => void }) {
  const queryClient = useQueryClient();
  const contacts = useQuery({ queryKey: ['dm', 'contacts'], queryFn: fetchContacts });
  const [to, setTo] = useState<string[]>(initialTo ? [initialTo] : []);
  const [filter, setFilter] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const byId = useMemo(() => new Map((contacts.data ?? []).map((c) => [c.id, c])), [contacts.data]);
  const q = filter.trim().toLowerCase();
  const matches = q
    ? (contacts.data ?? []).filter((c) => !to.includes(c.id) && (c.username.toLowerCase().includes(q) || c.displayName.toLowerCase().includes(q))).slice(0, 8)
    : [];
  const start = useMutation({
    mutationFn: () => startConversation({ userIds: to, title: to.length > 1 ? title : undefined, body }),
    onSuccess: (c) => {
      void queryClient.invalidateQueries({ queryKey: CONVERSATIONS });
      onStarted(c.id);
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start.mutate();
      }}
      className="space-y-3 rounded-lg border border-stone-800 p-4"
    >
      <h2 className="text-xl font-semibold">Nouveau message</h2>
      <div className="space-y-2">
        <p className="text-sm text-stone-400">À</p>
        <div className="flex flex-wrap gap-2">
          {to.map((id) => (
            <span key={id} className="flex items-center gap-1 rounded bg-stone-800 px-2 py-0.5 text-sm">
              {byId.get(id)?.displayName ?? '…'}
              <button type="button" onClick={() => setTo(to.filter((x) => x !== id))} className="text-stone-500 hover:text-stone-200" aria-label="Retirer">
                ✕
              </button>
            </span>
          ))}
        </div>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Chercher un joueur (pseudo ou nom)…" className={inputClass} />
        {matches.length > 0 && (
          <ul className="rounded border border-stone-800">
            {matches.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => (setTo([...to, c.id]), setFilter(''))}
                  className="w-full px-3 py-1 text-left text-sm hover:bg-stone-900"
                >
                  {c.displayName} <span className="text-stone-500">@{c.username}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {q && matches.length === 0 && contacts.isSuccess && <p className="text-sm text-stone-500">Aucun joueur trouvé dans cet univers.</p>}
      </div>
      {to.length > 1 && <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Nom du groupe (facultatif)" className={inputClass} />}
      <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Ton message…" className={inputClass} />
      <button disabled={to.length === 0 || !body.trim() || start.isPending} className="rounded bg-amber-600 px-4 py-1 font-semibold text-stone-950 disabled:opacity-50">
        Envoyer
      </button>
      {start.isError && <p className="text-sm text-red-400">{start.error.message}</p>}
    </form>
  );
}

/** L'onglet Messages : mes conversations à gauche, la conversation ouverte (ou un nouveau message) à droite. */
export function MessagesPanel({
  meId,
  conversationId,
  dmTo,
  onSelect,
  onNew,
}: {
  meId: string;
  conversationId?: string;
  dmTo?: string;
  onSelect: (id: string | undefined) => void;
  onNew: () => void;
}) {
  const conversations = useQuery({ queryKey: CONVERSATIONS, queryFn: fetchConversations });
  const list = conversations.data ?? [];
  const writing = dmTo !== undefined || (conversationId === undefined && conversations.isSuccess && list.length === 0);
  const current = writing ? undefined : (list.find((c) => c.id === conversationId) ?? (conversationId ? undefined : list[0]));

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <aside className="space-y-1 rounded-lg border border-stone-800 p-2">
        <button onClick={onNew} className="w-full rounded px-2 py-1 text-left text-sm font-semibold text-amber-400 hover:bg-stone-900">
          + Nouveau message
        </button>
        <ul>
          {list.map((c) => (
            <li key={c.id}>
              <button
                onClick={() => onSelect(c.id)}
                className={`w-full rounded px-2 py-1.5 text-left text-sm ${current?.id === c.id ? 'bg-stone-800' : 'hover:bg-stone-900'}`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate ${c.unread ? 'font-semibold text-stone-100' : 'text-stone-300'}`}>{dmTitle(c)}</span>
                  {c.unread > 0 && <span className="rounded bg-amber-600 px-1.5 text-xs text-stone-950">{c.unread}</span>}
                </span>
                {c.lastMessage && (
                  <span className="block truncate text-xs text-stone-500">
                    {c.lastMessage.authorId === meId && 'Toi : '}
                    {c.lastMessage.body}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
        {conversations.isSuccess && list.length === 0 && <p className="px-2 text-sm text-stone-500">Aucune conversation pour l’instant.</p>}
      </aside>
      {current ? (
        <Conversation key={current.id} conversation={current} onLeft={() => onSelect(undefined)} />
      ) : writing ? (
        <NewConversation key={dmTo ?? 'new'} initialTo={dmTo || undefined} onStarted={(id) => onSelect(id)} />
      ) : (
        <p className="text-stone-500">{conversations.isPending ? 'Chargement…' : 'Conversation introuvable.'}</p>
      )}
    </div>
  );
}
