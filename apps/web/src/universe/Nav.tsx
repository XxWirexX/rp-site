import { useEffect, useState } from 'react';
import type { Page } from '../router';

/** `short` : le nom dans la barre du bas sur téléphone, quand `label` est trop long. */
export type NavItem = { page: Page; label: string; short?: string; icon: string; badge?: number; hint?: string };
export type NavSection = { title: string; items: NavItem[] };

function Badge({ n }: { n?: number }) {
  if (!n) return null;
  return <span className="ml-auto rounded-full bg-amber-600 px-1.5 text-xs font-semibold leading-5 text-stone-950">{n > 99 ? '99+' : n}</span>;
}

/**
 * Le menu de l'univers. Sur grand écran, une colonne à gauche, rangée par
 * sections (Jouer, Communauté, Staff). Sur téléphone, une barre en bas avec
 * les entrées les plus utilisées, et « Menu » qui ouvre tout le reste.
 */
export function SideNav({ sections, current, onGo }: { sections: NavSection[]; current: Page; onGo: (p: Page) => void }) {
  return (
    <nav className="space-y-5" aria-label="Menu de l’univers">
      {sections.map((s) => (
        <div key={s.title}>
          <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wider text-stone-500">{s.title}</p>
          <ul>
            {s.items.map((item) => (
              <li key={item.page}>
                <button
                  onClick={() => onGo(item.page)}
                  title={item.hint}
                  aria-current={current === item.page ? 'page' : undefined}
                  className={`flex w-full items-center gap-3 rounded-md px-3 py-1.5 text-left text-sm transition ${
                    current === item.page ? 'bg-amber-950/50 font-medium text-amber-200' : 'text-stone-300 hover:bg-stone-900 hover:text-stone-100'
                  }`}
                >
                  <span aria-hidden className="w-5 text-center">
                    {item.icon}
                  </span>
                  {item.label}
                  <Badge n={item.badge} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** La barre du bas sur téléphone : quatre raccourcis et le menu complet. */
export function BottomNav({ sections, shortcuts, current, onGo }: { sections: NavSection[]; shortcuts: Page[]; current: Page; onGo: (p: Page) => void }) {
  const [open, setOpen] = useState(false);
  const all = sections.flatMap((s) => s.items);
  const items = shortcuts.flatMap((p) => all.filter((i) => i.page === p));
  // Une entrée du menu choisie : on referme le tiroir.
  useEffect(() => setOpen(false), [current]);
  const hidden = all.filter((i) => !shortcuts.includes(i.page)).reduce((n, i) => n + (i.badge ?? 0), 0);

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-x-0 bottom-16 max-h-[70vh] overflow-y-auto rounded-t-xl border-t border-stone-800 bg-stone-950 p-4" onClick={(e) => e.stopPropagation()}>
            <SideNav sections={sections} current={current} onGo={onGo} />
          </div>
        </div>
      )}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex h-16 border-t border-stone-800 bg-stone-950/95 backdrop-blur md:hidden" aria-label="Raccourcis">
        {items.map((item) => (
          <button
            key={item.page}
            onClick={() => onGo(item.page)}
            className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${current === item.page ? 'text-amber-300' : 'text-stone-400'}`}
          >
            <span aria-hidden className="text-lg leading-none">
              {item.icon}
            </span>
            {item.short ?? item.label}
            {!!item.badge && <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-amber-500" />}
          </button>
        ))}
        <button onClick={() => setOpen(!open)} className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${open ? 'text-amber-300' : 'text-stone-400'}`}>
          <span aria-hidden className="text-lg leading-none">
            ☰
          </span>
          Menu
          {hidden > 0 && <span className="absolute right-[22%] top-1.5 h-2 w-2 rounded-full bg-amber-500" />}
        </button>
      </nav>
    </>
  );
}
