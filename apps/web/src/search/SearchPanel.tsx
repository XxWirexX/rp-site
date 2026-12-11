import { searchResultsSchema, type Scene } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { inputClass } from '../auth/Field';
import { request } from '../auth/api';
import { CharacterAvatar } from '../characters/CharacterAvatar';

const fetchSearch = async (q: string) => searchResultsSchema.parse(await request(`/search?q=${encodeURIComponent(q)}`));
const when = (iso: string) => new Date(iso).toLocaleDateString('fr', { day: 'numeric', month: 'short' });

/** Met en valeur le terme cherché dans un extrait. */
function Highlight({ text, q }: { text: string; q: string }) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-amber-900/60 px-0.5 text-stone-100">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (count === 0) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-stone-400">
        {title} <span className="text-stone-600">({count})</span>
      </h3>
      <ul className="space-y-1">{children}</ul>
    </section>
  );
}

const row = 'block w-full rounded px-3 py-2 text-left hover:bg-stone-900';

export type SearchGo = {
  search: (q: string) => void;
  character: (id: string) => void;
  scene: (scene: Pick<Scene, 'id' | 'locationId'>) => void;
  wiki: (id: string) => void;
};

/** La page de résultats de la recherche globale. */
export function SearchPanel({ query, go }: { query: string; go: SearchGo }) {
  const [text, setText] = useState(query);
  useEffect(() => setText(query), [query]);
  const q = query.trim();
  const results = useQuery({ queryKey: ['search', q], queryFn: () => fetchSearch(q), enabled: q.length >= 2 });
  const r = results.data;
  const total = r ? r.characters.length + r.scenes.length + r.posts.length + r.wiki.length : 0;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (text.trim().length >= 2) go.search(text.trim());
  }

  return (
    <div className="space-y-5 rounded-lg border border-stone-800 p-5">
      <form onSubmit={onSubmit} className="flex gap-2">
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Un perso, une scène, un mot d’un post, une page du wiki…" className={inputClass} />
        <button disabled={text.trim().length < 2} className="rounded bg-amber-600 px-4 font-semibold text-stone-950 disabled:opacity-50">
          Chercher
        </button>
      </form>
      {q.length < 2 && <p className="text-stone-500">Tape au moins deux lettres.</p>}
      {results.isPending && q.length >= 2 && <p className="text-stone-500">Recherche…</p>}
      {results.isError && <p className="text-red-400">{results.error.message}</p>}
      {r && total === 0 && <p className="text-stone-500">Rien trouvé pour « {q} ».</p>}
      {r && (
        <>
          <Group title="Persos" count={r.characters.length}>
            {r.characters.map((c) => (
              <li key={c.id}>
                <button onClick={() => go.character(c.id)} className={`${row} flex items-center gap-3`}>
                  <CharacterAvatar character={c} size="h-8 w-8" />
                  <span style={c.color ? { color: c.color } : undefined} className="font-semibold">
                    <Highlight text={c.name} q={q} />
                  </span>
                  <span className="text-sm text-stone-500">@{c.owner.username}</span>
                </button>
              </li>
            ))}
          </Group>
          <Group title="Scènes" count={r.scenes.length}>
            {r.scenes.map((s) => (
              <li key={s.id}>
                <button onClick={() => go.scene(s)} className={row}>
                  <span className="font-semibold">
                    <Highlight text={s.title} q={q} />
                  </span>
                  <span className="ml-2 text-sm text-stone-500">{s.status === 'ended' ? 'terminée' : 'en cours'}</span>
                </button>
              </li>
            ))}
          </Group>
          <Group title="Dans les posts" count={r.posts.length}>
            {r.posts.map((p) => (
              <li key={p.id}>
                <button onClick={() => go.scene({ id: p.sceneId, locationId: p.locationId })} className={row}>
                  <span className="text-sm text-stone-400">
                    <span className="font-semibold text-stone-200">{p.author}</span> dans {p.sceneTitle} · {when(p.createdAt)}
                  </span>
                  <span className="block text-sm text-stone-300">
                    <Highlight text={p.excerpt} q={q} />
                  </span>
                </button>
              </li>
            ))}
          </Group>
          <Group title="Wiki" count={r.wiki.length}>
            {r.wiki.map((w) => (
              <li key={w.id}>
                <button onClick={() => go.wiki(w.id)} className={row}>
                  <span className="font-semibold">
                    <Highlight text={w.title} q={q} />
                  </span>
                  {w.category && <span className="ml-2 text-xs uppercase text-amber-500">{w.category}</span>}
                  <span className="block text-sm text-stone-400">
                    <Highlight text={w.excerpt} q={q} />
                  </span>
                </button>
              </li>
            ))}
          </Group>
        </>
      )}
    </div>
  );
}
