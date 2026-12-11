import { SCENE_STATUS_LABELS, SCENE_VISIBILITY_LABELS, type Character, type Location, type Post, type PostPage } from '@kataru/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { NotificationPage } from '@kataru/shared';
import { markRead } from '../notifications/api';
import { CharacterAvatar } from '../characters/CharacterAvatar';
import { fetchCharacters } from '../universe/api';
import { fetchPosts, fetchScene, inviteToScene, removeFromScene, updateScene, type Channel } from './api';
import { Composer } from './Composer';
import { PostItem } from './PostItem';
import { upsertPost } from './posts-cache';
import { useSceneRealtime, type Typist } from '../realtime/useSceneRealtime';

function PostList({ sceneId, channel, meId }: { sceneId: string; channel: Channel; meId: string }) {
  const queryClient = useQueryClient();
  const key = ['posts', sceneId, channel];
  const posts = useInfiniteQuery({
    queryKey: key,
    queryFn: ({ pageParam }) => fetchPosts(sceneId, channel, pageParam),
    initialPageParam: undefined as string | undefined,
    // « Page suivante » = posts plus anciens : on repart du plus ancien affiché.
    getNextPageParam: (last) => (last.hasMore ? last.posts[0]?.id : undefined),
  });
  const list = (posts.data?.pages ?? []).toReversed().flatMap((p) => p.posts);
  const onChange = (p: Post) => queryClient.setQueryData(key, (d: InfiniteData<PostPage, string | undefined> | undefined) => upsertPost(d, p));

  return (
    <div className="space-y-1">
      {posts.hasNextPage && (
        <button onClick={() => posts.fetchNextPage()} disabled={posts.isFetchingNextPage} className="w-full py-2 text-sm text-stone-400 hover:text-stone-200">
          {posts.isFetchingNextPage ? 'Chargement…' : 'Voir les posts précédents'}
        </button>
      )}
      {posts.isPending && <p className="text-sm text-stone-500">Chargement…</p>}
      {posts.isError && <p className="text-sm text-red-400">{posts.error.message}</p>}
      {posts.isSuccess && list.length === 0 && (
        <p className="py-6 text-center text-sm text-stone-500">{channel === 'story' ? 'Personne n’a encore écrit. À toi de lancer la scène !' : 'Rien dans les coulisses.'}</p>
      )}
      <ol className="space-y-1">
        {list.map((p) => (
          <PostItem key={p.id} post={p} onChange={onChange} canReport={p.author?.id !== meId} />
        ))}
      </ol>
    </div>
  );
}

/** « Naruto est en train d'écrire… » (le nom du perso dans le récit, du joueur dans les coulisses). */
function TypingLine({ typists }: { typists: Typist[] }) {
  const names = typists.map((t) => t.characterName ?? t.user.displayName);
  return (
    <p className="h-5 text-sm italic text-stone-500" aria-live="polite">
      {names.length === 1 && `${names[0]} est en train d’écrire…`}
      {names.length > 1 && `${names.slice(0, -1).join(', ')} et ${names.at(-1)} sont en train d’écrire…`}
    </p>
  );
}

/** Gestion de la scène (créateur ou staff) : inviter, terminer/rouvrir, ouverte/privée. */
function ManageScene({ sceneId, participants, status, visibility }: { sceneId: string; participants: string[]; status: 'ongoing' | 'ended'; visibility: 'open' | 'private' }) {
  const queryClient = useQueryClient();
  const directory = useQuery({ queryKey: ['characters', 'all'], queryFn: fetchCharacters });
  const [invite, setInvite] = useState('');
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['scene', sceneId] });
  const update = useMutation({ mutationFn: (input: Parameters<typeof updateScene>[1]) => updateScene(sceneId, input), onSuccess: refresh });
  const add = useMutation({ mutationFn: () => inviteToScene(sceneId, invite), onSuccess: () => { setInvite(''); refresh(); } });
  const candidates = (directory.data ?? []).filter((c) => c.status === 'active' && !participants.includes(c.id));

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <select value={invite} onChange={(e) => setInvite(e.target.value)} className="rounded border border-stone-700 bg-stone-900 px-2 py-1">
        <option value="">Inviter un perso…</option>
        {candidates.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} (@{c.owner.username})
          </option>
        ))}
      </select>
      <button disabled={!invite || add.isPending} onClick={() => add.mutate()} className="rounded border border-stone-700 px-2 py-1 hover:border-stone-500 disabled:opacity-50">
        Inviter
      </button>
      <button onClick={() => update.mutate({ visibility: visibility === 'open' ? 'private' : 'open' })} className="rounded border border-stone-700 px-2 py-1 hover:border-stone-500">
        Rendre {visibility === 'open' ? 'privée' : 'ouverte'}
      </button>
      <button
        onClick={() => (status === 'ended' || window.confirm('Terminer la scène ? Plus personne ne pourra y poster (les coulisses restent ouvertes).')) && update.mutate({ status: status === 'ongoing' ? 'ended' : 'ongoing' })}
        className="rounded border border-stone-700 px-2 py-1 hover:border-stone-500"
      >
        {status === 'ongoing' ? 'Terminer la scène' : 'Rouvrir la scène'}
      </button>
      {(update.error ?? add.error) && <p className="w-full text-red-400">{(update.error ?? add.error)!.message}</p>}
    </div>
  );
}

/** Une scène : en-tête, onglets Récit / Coulisses, fil de posts et zone d'écriture. */
export function SceneView({
  sceneId,
  location,
  playable,
  activeId,
  meId,
  isStaff,
  onBack,
}: {
  sceneId: string;
  location?: Location;
  playable: Character[];
  activeId: string | null;
  meId: string;
  isStaff: boolean;
  onBack: () => void;
}) {
  const queryClient = useQueryClient();
  const scene = useQuery({ queryKey: ['scene', sceneId], queryFn: () => fetchScene(sceneId) });
  const [channel, setChannel] = useState<Channel>('story');
  const live = useSceneRealtime(sceneId, meId, isStaff);

  // J'ouvre la scène : ses notifications (mentions, réponses, invitation) sont lues.
  useEffect(() => {
    const cached = queryClient.getQueryData<NotificationPage>(['notifications']);
    if (cached && !cached.notifications.some((n) => !n.read && n.scene?.id === sceneId)) return;
    void markRead({ sceneId }).then((page) => queryClient.setQueryData(['notifications'], page));
  }, [sceneId, queryClient]);
  const leave = useMutation({
    mutationFn: (characterId: string) => removeFromScene(sceneId, characterId),
    // Après avoir quitté une scène privée, elle n'est plus lisible : la requête échoue et on affiche « Retour ».
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['scene', sceneId] }),
  });

  if (scene.isPending) return <p className="text-stone-400">Chargement de la scène…</p>;
  if (scene.isError)
    return (
      <div className="space-y-2">
        <button onClick={onBack} className="text-sm text-stone-400 hover:text-stone-200">← Retour</button>
        <p className="text-red-400">{scene.error.message}</p>
      </div>
    );

  const s = scene.data;
  const mine = s.participants.filter((p) => p.ownerId === meId);
  const isPrivateOutsider = s.visibility === 'private' && mine.length === 0;
  const disabled =
    channel === 'story' && s.status === 'ended'
      ? 'Scène terminée : le récit est clos. Les coulisses restent ouvertes.'
      : channel === 'story' && isPrivateOutsider && !s.canManage
        ? 'Scène privée : il faut y être invité pour écrire.'
        : undefined;

  function onPosted(p: Post) {
    const key = ['posts', sceneId, p.kind === 'ooc' ? 'ooc' : 'story'];
    queryClient.setQueryData(key, (d: InfiniteData<PostPage, string | undefined> | undefined) => upsertPost(d, p));
    if (p.kind !== 'ooc') {
      void queryClient.invalidateQueries({ queryKey: ['scene', sceneId] });
      void queryClient.invalidateQueries({ queryKey: ['scenes', 'to-reply'] });
    }
  }

  return (
    <section className="space-y-4">
      <button onClick={onBack} className="text-sm text-stone-400 hover:text-stone-200">
        ← {location?.name ?? 'Retour'}
      </button>
      <header className="space-y-2 rounded-lg border border-stone-800 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-2xl font-semibold">{s.title}</h2>
          <span className="text-xs text-stone-400">
            {SCENE_VISIBILITY_LABELS[s.visibility]} · {SCENE_STATUS_LABELS[s.status]}
            {s.createdBy && ` · ouverte par @${s.createdBy.username}`}
          </span>
        </div>
        {s.summary && <p className="text-sm text-stone-400">{s.summary}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {s.participants.map((p) => (
            <span key={p.id} className="flex items-center gap-1 text-sm">
              <CharacterAvatar character={p} size="h-6 w-6" />
              <span style={p.color ? { color: p.color } : undefined}>{p.name}</span>
              {(p.ownerId === meId || s.canManage) && (
                <button
                  onClick={() => window.confirm(`Retirer ${p.name} de la scène ?`) && leave.mutate(p.id)}
                  className="text-xs text-stone-600 hover:text-red-300"
                  title="Retirer de la scène"
                >
                  ✕
                </button>
              )}
            </span>
          ))}
          {s.participants.length === 0 && <span className="text-sm text-stone-500">Aucun participant pour l’instant.</span>}
        </div>
        <p className="text-xs text-stone-500">
          <span className={live.connected ? 'text-emerald-400' : 'text-stone-600'} title={live.connected ? 'En direct' : 'Hors ligne : reconnexion…'}>
            ●
          </span>{' '}
          {live.viewers.length > 0 ? `Ici en ce moment : ${live.viewers.map((v) => v.displayName).join(', ')}` : live.connected ? '' : 'Reconnexion au direct…'}
        </p>
        {s.canManage && <ManageScene sceneId={s.id} participants={s.participants.map((p) => p.id)} status={s.status} visibility={s.visibility} />}
      </header>

      <nav className="flex gap-1 border-b border-stone-800">
        {(
          [
            ['story', 'Récit'],
            ['ooc', 'Coulisses (HRP)'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setChannel(id)}
            className={`px-3 py-2 text-sm ${channel === id ? 'border-b-2 border-amber-500 text-stone-100' : 'text-stone-400 hover:text-stone-200'}`}
          >
            {label}
          </button>
        ))}
      </nav>

      <PostList key={channel} sceneId={s.id} channel={channel} meId={meId} />
      <TypingLine typists={live.typists.filter((t) => t.channel === channel)} />
      {/* Le geste qui n'est pas évident : on rejoint une scène ouverte en y écrivant. */}
      {channel === 'story' && !disabled && s.visibility === 'open' && mine.length === 0 && playable.length > 0 && (
        <p className="rounded border border-amber-900/60 bg-amber-950/20 p-3 text-sm text-amber-100">
          Tu n’es pas encore dans cette scène. Écris ton premier post ci-dessous pour la rejoindre avec ton perso.
        </p>
      )}
      <Composer key={`${s.id}:${channel}`} sceneId={s.id} channel={channel} playable={playable} activeId={activeId} isStaff={isStaff} disabled={disabled} onPosted={onPosted} />
    </section>
  );
}
