import type { WikiPage, WikiPageSummary } from '@kataru/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { inputClass } from '../auth/Field';
import { createWikiPage, deleteWikiPage, fetchWikiPage, fetchWikiPages, fetchWikiRevisions, searchWiki, updateWikiPage } from './api';
import { WIKI_HELP, WikiText } from './WikiText';

const when = (iso: string) => new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const LIST = ['wiki', 'pages'];

type Nav = { open: (id: string) => void; create: (title?: string) => void; home: () => void };

/** Retrouver une page par son titre dans le sommaire (liens [[Titre]]). */
function useTitles(pages: WikiPageSummary[]) {
  const byTitle = new Map(pages.map((p) => [p.title.toLowerCase(), p.id]));
  return { exists: (t: string) => byTitle.has(t.toLowerCase()), idOf: (t: string) => byTitle.get(t.toLowerCase()) };
}

function Editor({ page, initialTitle, categories, onSaved, onCancel }: {
  page?: WikiPage;
  initialTitle?: string;
  categories: string[];
  onSaved: (p: WikiPage) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(page?.title ?? initialTitle ?? '');
  const [category, setCategory] = useState(page?.category ?? '');
  const [body, setBody] = useState(page?.body ?? '');
  const [preview, setPreview] = useState(false);
  const save = useMutation({
    mutationFn: () => (page ? updateWikiPage(page.id, { title, category, body }) : createWikiPage({ title, category, body })),
    onSuccess: (p) => {
      void queryClient.invalidateQueries({ queryKey: ['wiki'] });
      queryClient.setQueryData(['wiki', 'page', p.id], p);
      onSaved(p);
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-3 rounded-lg border border-stone-800 p-4"
    >
      <h2 className="text-xl font-semibold">{page ? 'Modifier la page' : 'Nouvelle page'}</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Titre" className={inputClass} />
        <input value={category} onChange={(e) => setCategory(e.target.value)} maxLength={40} list="wiki-categories" placeholder="Catégorie (ex. Clans)" className={inputClass} />
        <datalist id="wiki-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <div className="flex gap-3 text-sm">
        <button type="button" onClick={() => setPreview(false)} className={preview ? 'text-stone-500' : 'text-stone-100'}>
          Écrire
        </button>
        <button type="button" onClick={() => setPreview(true)} className={preview ? 'text-stone-100' : 'text-stone-500'}>
          Aperçu
        </button>
      </div>
      {preview ? (
        <div className="min-h-40 rounded border border-stone-800 p-3">
          <WikiText text={body} exists={() => true} onLink={() => undefined} />
        </div>
      ) : (
        <textarea rows={16} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputClass} font-mono text-sm`} />
      )}
      <p className="text-xs text-stone-500">{WIKI_HELP}</p>
      <div className="flex gap-2">
        <button disabled={!title.trim() || save.isPending} className="rounded bg-amber-600 px-4 py-1 font-semibold text-stone-950 disabled:opacity-50">
          Enregistrer
        </button>
        <button type="button" onClick={onCancel} className="rounded border border-stone-700 px-4 py-1">
          Annuler
        </button>
      </div>
      {save.isError && <p className="text-sm text-red-400">{save.error.message}</p>}
    </form>
  );
}

function History({ page }: { page: WikiPage }) {
  const revisions = useQuery({ queryKey: ['wiki', 'revisions', page.id], queryFn: () => fetchWikiRevisions(page.id) });
  const [open, setOpen] = useState<string>();
  if (revisions.data?.length === 0) return <p className="text-sm text-stone-500">Pas encore de version précédente.</p>;
  return (
    <ul className="space-y-1 text-sm">
      {revisions.data?.map((r) => (
        <li key={r.id} className="rounded border border-stone-800">
          <button onClick={() => setOpen(open === r.id ? undefined : r.id)} className="w-full px-3 py-1 text-left text-stone-400 hover:text-stone-200">
            Version du {when(r.createdAt)}
            {r.editedBy && ` · par @${r.editedBy.username}`}
          </button>
          {open === r.id && (
            <div className="border-t border-stone-800 p-3">
              <p className="mb-2 font-semibold">{r.title}</p>
              <WikiText text={r.body} exists={() => true} onLink={() => undefined} />
              <p className="mt-2 text-xs text-stone-500">Pour revenir à cette version, copie son texte dans l’éditeur.</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function PageView({ id, pages, isStaff, nav }: { id: string; pages: WikiPageSummary[]; isStaff: boolean; nav: Nav }) {
  const queryClient = useQueryClient();
  const page = useQuery({ queryKey: ['wiki', 'page', id], queryFn: () => fetchWikiPage(id) });
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  const [missing, setMissing] = useState<string>();
  const titles = useTitles(pages);
  const remove = useMutation({
    mutationFn: () => deleteWikiPage(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['wiki'] });
      nav.home();
    },
  });
  if (page.isError) return <p className="text-stone-500">Cette page n’existe pas (ou plus).</p>;
  if (!page.data) return <p className="text-stone-500">Chargement…</p>;
  const p = page.data;
  if (mode === 'edit')
    return <Editor page={p} categories={[...new Set(pages.map((x) => x.category).filter(Boolean))]} onSaved={() => setMode('view')} onCancel={() => setMode('view')} />;

  const onLink = (title: string) => {
    const target = titles.idOf(title);
    if (target) return nav.open(target);
    if (isStaff) return nav.create(title);
    setMissing(title);
  };
  return (
    <article className="space-y-4 rounded-lg border border-stone-800 p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          {p.category && <p className="text-xs uppercase tracking-wide text-amber-500">{p.category}</p>}
          <h2 className="text-3xl font-semibold">{p.title}</h2>
          <p className="text-xs text-stone-500">
            Modifiée le {when(p.updatedAt)}
            {p.updatedBy && ` par @${p.updatedBy.username}`}
          </p>
        </div>
        {p.canEdit && (
          <div className="flex gap-2 text-sm">
            <button onClick={() => setMode('edit')} className="rounded border border-stone-700 px-3 py-1 hover:border-stone-500">
              Modifier
            </button>
            <button onClick={() => setMode(mode === 'history' ? 'view' : 'history')} className="rounded border border-stone-700 px-3 py-1 hover:border-stone-500">
              {mode === 'history' ? 'Fermer l’historique' : 'Historique'}
            </button>
            <button
              onClick={() => window.confirm(`Supprimer la page « ${p.title} » et son historique ?`) && remove.mutate()}
              className="rounded border border-stone-800 px-3 py-1 text-stone-400 hover:border-red-800 hover:text-red-300"
            >
              Supprimer
            </button>
          </div>
        )}
      </header>
      {mode === 'history' && <History page={p} />}
      {missing && <p className="rounded bg-stone-900 p-2 text-sm text-stone-400">La page « {missing} » n’existe pas encore.</p>}
      {p.body.trim() ? <WikiText text={p.body} exists={titles.exists} onLink={onLink} /> : <p className="text-stone-500">Page vide.</p>}
      {p.backlinks.length > 0 && (
        <footer className="border-t border-stone-800 pt-3 text-sm text-stone-400">
          Pages qui mènent ici :{' '}
          {p.backlinks.map((b, i) => (
            <span key={b.id}>
              {i > 0 && ', '}
              <button onClick={() => nav.open(b.id)} className="text-amber-400 hover:text-amber-300">
                {b.title}
              </button>
            </span>
          ))}
        </footer>
      )}
    </article>
  );
}

function Home({ pages, isStaff, nav }: { pages: WikiPageSummary[]; isStaff: boolean; nav: Nav }) {
  return (
    <section className="space-y-3 rounded-lg border border-stone-800 p-5">
      <h2 className="text-2xl font-semibold">Wiki de l’univers</h2>
      <p className="text-stone-400">
        Le contexte de l’univers : histoire, règles, clans, lieux… Le staff écrit les pages, tout le monde les lit.
      </p>
      {pages.length === 0 &&
        (isStaff ? (
          <button onClick={() => nav.create()} className="rounded bg-amber-600 px-4 py-1 font-semibold text-stone-950">
            Écrire la première page
          </button>
        ) : (
          <p className="text-stone-500">Le staff n’a pas encore écrit de page.</p>
        ))}
      {pages.length > 0 && <p className="text-sm text-stone-500">Choisis une page dans le sommaire, ou cherche un mot.</p>}
    </section>
  );
}

/** L'onglet Wiki : sommaire et recherche à gauche, la page à droite. */
export function WikiPanel({ pageId, creating, isStaff, go }: { pageId?: string; creating?: boolean; isStaff: boolean; go: Nav }) {
  // Le titre proposé quand on suit un lien [[Titre]] vers une page qui n'existe pas encore.
  const [createdTitle, setCreatedTitle] = useState<string>();
  const nav: Nav = {
    open: go.open,
    home: go.home,
    create: (title) => {
      setCreatedTitle(title);
      go.create();
    },
  };
  const pages = useQuery({ queryKey: LIST, queryFn: fetchWikiPages });
  const list = pages.data ?? [];
  const [q, setQ] = useState('');
  const query = useDeferredValue(q.trim());
  const results = useQuery({ queryKey: ['wiki', 'search', query], queryFn: () => searchWiki(query), enabled: query.length >= 2 });
  const groups = new Map<string, WikiPageSummary[]>();
  for (const p of list) groups.set(p.category || 'Général', [...(groups.get(p.category || 'Général') ?? []), p]);

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <aside className="space-y-3 rounded-lg border border-stone-800 p-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher dans le wiki…" className={inputClass} />
        {query.length >= 2 ? (
          <div className="space-y-2 text-sm">
            {results.data?.length === 0 && <p className="text-stone-500">Rien trouvé.</p>}
            {results.data?.map((r) => (
              <button key={r.id} onClick={() => (nav.open(r.id), setQ(''))} className="block w-full rounded p-1 text-left hover:bg-stone-900">
                <span className="font-semibold text-stone-100">{r.title}</span>
                <span className="block text-xs text-stone-500">{r.excerpt}</span>
              </button>
            ))}
          </div>
        ) : (
          <nav className="space-y-3 text-sm">
            <button onClick={nav.home} className="text-stone-300 hover:text-stone-100">
              Accueil du wiki
            </button>
            {[...groups].map(([category, items]) => (
              <div key={category}>
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{category}</p>
                <ul>
                  {items.map((p) => (
                    <li key={p.id}>
                      <button
                        onClick={() => nav.open(p.id)}
                        className={`w-full truncate rounded px-2 py-0.5 text-left ${p.id === pageId ? 'bg-stone-800 text-stone-100' : 'text-stone-300 hover:bg-stone-900'}`}
                      >
                        {p.title}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        )}
        {isStaff && (
          <button onClick={() => nav.create()} className="w-full rounded px-2 py-1 text-left text-sm text-amber-400 hover:bg-stone-900">
            + Nouvelle page
          </button>
        )}
      </aside>
      {creating && isStaff ? (
        <Editor
          key={createdTitle ?? 'new'}
          initialTitle={createdTitle}
          categories={[...new Set(list.map((x) => x.category).filter(Boolean))]}
          onSaved={(p) => nav.open(p.id)}
          onCancel={nav.home}
        />
      ) : pageId ? (
        <PageView key={pageId} id={pageId} pages={list} isStaff={isStaff} nav={nav} />
      ) : (
        <Home pages={list} isStaff={isStaff} nav={nav} />
      )}
    </div>
  );
}
