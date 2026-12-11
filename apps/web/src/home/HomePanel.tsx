import { notificationText, type Character, type Notification, type NotificationPage, type Scene, type UniverseView } from '@kataru/shared';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { CharacterAvatar } from '../characters/CharacterAvatar';
import type { Mode as CharacterMode } from '../characters/CharactersPanel';
import { fetchMyScenes, fetchToReply } from '../notifications/api';
import { fetchLocations } from '../scenes/api';
import { FORMAT_HELP } from '../scenes/RichText';

export type Go = {
  scene: (scene: { id: string; locationId: string }) => void;
  characters: (initial?: CharacterMode) => void;
  world: () => void;
  hrp: () => void;
  universe: () => void;
};

const when = (iso: string) =>
  new Date(iso).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// ── Premiers pas ─────────────────────────────────────────────────────────────

type Step = { done: boolean; title: string; help: string; action?: { label: string; run: () => void } };

/**
 * Le parcours d'accueil : les étapes pour arriver à son premier post, cochées
 * automatiquement d'après l'état réel (persos, validation, scènes).
 * Il disparaît une fois tout fait, ou si le joueur le masque.
 */
function FirstSteps({ view, mine, isStaff, inScene, go }: { view: UniverseView; mine: Character[]; isStaff: boolean; inScene: boolean; go: Go }) {
  const locations = useQuery({ queryKey: ['locations'], queryFn: fetchLocations });
  // Un parcours par univers : on peut le masquer ici et le suivre ailleurs.
  const hideKey = `kataru:first-steps-hidden:${view.universe.slug}`;
  const [hidden, setHidden] = useState(() => localStorage.getItem(hideKey) === '1');

  const submitted = mine.some((c) => c.reviewStatus !== 'draft' && c.reviewStatus !== 'rejected');
  const approved = mine.some((c) => c.reviewStatus === 'approved' && c.status === 'active');
  const changesRequested = mine.find((c) => c.reviewStatus === 'changes_requested');

  const steps: Step[] = [
    ...(isStaff
      ? [
          {
            done: view.universe.sheetTemplate.fields.length > 0,
            title: 'Staff : décris la fiche de perso',
            help: 'Les champs que chaque joueur remplira (âge, clan, techniques…).',
            action: { label: 'Modèle de fiche', run: go.universe },
          },
          {
            done: (locations.data?.length ?? 0) > 0,
            title: 'Staff : crée les lieux du monde',
            help: 'Les lieux remplacent les salons Discord : pays, villages, endroits précis. Les scènes se jouent dedans.',
            action: { label: 'Créer un lieu', run: go.world },
          },
        ]
      : []),
    {
      done: mine.length > 0,
      title: 'Crée ton perso',
      help: 'Remplis sa fiche. Elle s’enregistre toute seule en brouillon, tu peux y revenir.',
      action: { label: 'Nouveau perso', run: () => go.characters({ kind: 'new' }) },
    },
    {
      done: submitted,
      title: 'Envoie sa fiche au staff',
      help: changesRequested
        ? `Le staff demande des modifications sur ${changesRequested.name} : corrige puis renvoie.`
        : 'Quand la fiche est prête, bouton « Soumettre » sur ton perso.',
      action: mine.length > 0 ? { label: 'Mes persos', run: () => go.characters(changesRequested ? { kind: 'view', id: changesRequested.id } : undefined) } : undefined,
    },
    {
      done: approved,
      title: 'Attends la validation',
      help: 'Tu recevras une notification ici dès que le staff aura relu ta fiche.',
    },
    {
      done: inScene,
      title: 'Joue ta première scène',
      help: 'Va dans « Lieux », choisis un endroit, puis rejoins une scène ouverte (écris simplement dedans) ou ouvre la tienne.',
      action: approved ? { label: 'Explorer les lieux', run: go.world } : undefined,
    },
  ];

  const left = steps.filter((s) => !s.done).length;
  if (left === 0 || hidden) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <section className="space-y-3 rounded-lg border border-amber-900/60 bg-amber-950/20 p-4">
      <header className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">Premiers pas dans {view.universe.name}</h2>
          <p className="text-sm text-stone-400">
            Encore {left} étape{left > 1 ? 's' : ''} avant de jouer.
          </p>
        </div>
        <button
          onClick={() => {
            localStorage.setItem(hideKey, '1');
            setHidden(true);
          }}
          className="text-xs text-stone-500 hover:text-stone-300"
        >
          Masquer
        </button>
      </header>
      <ol className="space-y-2">
        {steps.map((s, i) => (
          <li key={s.title} className={`flex gap-3 ${i === next ? '' : 'opacity-70'}`}>
            <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${s.done ? 'bg-emerald-700 text-white' : i === next ? 'bg-amber-600 text-stone-950' : 'bg-stone-800 text-stone-400'}`}>
              {s.done ? '✓' : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className={s.done ? 'text-stone-400 line-through' : 'font-medium'}>{s.title}</p>
              {!s.done && <p className="text-sm text-stone-400">{s.help}</p>}
            </div>
            {!s.done && s.action && i === next && (
              <button onClick={s.action.run} className="h-fit shrink-0 rounded bg-amber-600 px-3 py-1 text-sm font-semibold text-stone-950 hover:bg-amber-500">
                {s.action.label}
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Le mode d'emploi en quelques lignes, repliable. */
function HowTo() {
  return (
    <details className="rounded-lg border border-stone-800 p-4 text-sm">
      <summary className="cursor-pointer font-semibold">Comment on joue ici ?</summary>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-stone-300">
        <li>
          <strong>Lieux</strong> : le monde est découpé en lieux (pays › village › endroit). Chaque lieu contient des <strong>scènes</strong>.
        </li>
        <li>
          <strong>Une scène</strong> = un moment de RP entre quelques persos. <em>Ouverte</em> : n’importe qui peut la rejoindre en y écrivant.{' '}
          <em>Privée</em> : sur invitation.
        </li>
        <li>
          <strong>Récit</strong> : tu écris <em>en tant que</em> ton perso (choisis-le au-dessus de la zone de texte). <strong>Coulisses</strong> : le HRP
          de la scène (organisation, questions).
        </li>
        <li>
          Mise en forme : <code className="text-amber-300">{FORMAT_HELP}</code>
        </li>
        <li>
          <code className="text-amber-300">@Nom</code> mentionne un perso : son joueur est notifié. Tu es aussi prévenu quand quelqu’un écrit dans une
          de tes scènes.
        </li>
        <li>Pas de pression : le RP marche en direct comme en différé. Reviens quand tu veux, « À toi de répondre » te dit où on t’attend.</li>
      </ul>
    </details>
  );
}

// ── Scènes et notifications ──────────────────────────────────────────────────

function SceneRow({ scene, onOpen, hint }: { scene: Scene; onOpen: () => void; hint?: ReactNode }) {
  return (
    <li>
      <button onClick={onOpen} className="flex w-full items-center gap-3 rounded border border-stone-800 p-2 text-left hover:border-stone-600">
        <div className="flex -space-x-2">
          {scene.participants.slice(0, 3).map((p) => (
            <CharacterAvatar key={p.id} character={p} size="h-7 w-7" />
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{scene.title}</p>
          <p className="truncate text-xs text-stone-500">
            {scene.participants.map((p) => p.name).join(', ')}
            {scene.lastPostAt && ` · ${when(scene.lastPostAt)}`}
          </p>
        </div>
        {hint}
      </button>
    </li>
  );
}

function NotificationItem({ n, onOpen }: { n: Notification; onOpen: () => void }) {
  const icon = { mention: '@', reply: '✎', invite: '✉', review: '✓', warning: '!', suspension: '⛔', report: '⚑', announcement: '📢' }[n.kind];
  return (
    <li>
      <button onClick={onOpen} className={`flex w-full gap-3 rounded px-2 py-2 text-left hover:bg-stone-900 ${n.read ? 'text-stone-500' : ''}`}>
        <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs ${n.read ? 'bg-stone-800' : 'bg-amber-600 text-stone-950'}`}>{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm">{notificationText(n)}</span>
          <span className="block text-xs text-stone-500">{when(n.createdAt)}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * L'accueil : le parcours « premiers pas », les scènes où l'on m'attend,
 * mes scènes en cours et mes notifications. C'est l'onglet par défaut.
 */
export function HomePanel({
  view,
  mine,
  isStaff,
  notifications,
  markRead,
  go,
}: {
  view: UniverseView;
  mine: Character[];
  isStaff: boolean;
  notifications: NotificationPage | undefined;
  markRead: (input: { ids: string[] } | { all: true }) => void;
  go: Go;
}) {
  const toReply = useQuery({ queryKey: ['scenes', 'to-reply'], queryFn: fetchToReply });
  const myScenes = useQuery({ queryKey: ['scenes', 'mine'], queryFn: fetchMyScenes });
  const waiting = new Set((toReply.data ?? []).map((s) => s.id));
  const others = (myScenes.data ?? []).filter((s) => !waiting.has(s.id));
  const list = notifications?.notifications ?? [];

  function open(n: Notification) {
    if (!n.read) markRead({ ids: [n.id] });
    if (n.scene) go.scene(n.scene);
    else if (n.character) go.characters({ kind: 'view', id: n.character.id });
    else if (n.kind === 'announcement') go.hrp();
  }

  return (
    <div className="space-y-4">
      {myScenes.isSuccess && <FirstSteps view={view} mine={mine} isStaff={isStaff} inScene={(myScenes.data?.length ?? 0) > 0} go={go} />}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="space-y-3 rounded-lg border border-stone-800 p-4">
          <h2 className="font-semibold">
            À toi de répondre {toReply.data?.length ? <span className="text-amber-400">({toReply.data.length})</span> : null}
          </h2>
          {toReply.isSuccess && toReply.data.length === 0 && (
            <p className="text-sm text-stone-500">Personne ne t’attend pour l’instant.</p>
          )}
          <ul className="space-y-2">
            {toReply.data?.map((s) => (
              <SceneRow key={s.id} scene={s} onOpen={() => go.scene(s)} hint={<span className="text-xs text-amber-400">à toi</span>} />
            ))}
          </ul>
          {others.length > 0 && (
            <>
              <h3 className="pt-2 text-sm font-semibold text-stone-400">Mes autres scènes en cours</h3>
              <ul className="space-y-2">
                {others.map((s) => (
                  <SceneRow key={s.id} scene={s} onOpen={() => go.scene(s)} />
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="space-y-2 rounded-lg border border-stone-800 p-4">
          <header className="flex items-center justify-between">
            <h2 className="font-semibold">
              Notifications {notifications?.unread ? <span className="text-amber-400">({notifications.unread})</span> : null}
            </h2>
            {notifications?.unread ? (
              <button onClick={() => markRead({ all: true })} className="text-xs text-stone-400 hover:text-stone-200">
                Tout marquer comme lu
              </button>
            ) : null}
          </header>
          {notifications && list.length === 0 && <p className="text-sm text-stone-500">Rien de neuf.</p>}
          <ul className="max-h-[28rem] overflow-y-auto">
            {list.map((n) => (
              <NotificationItem key={n.id} n={n} onOpen={() => open(n)} />
            ))}
          </ul>
        </section>
      </div>

      <HowTo />
    </div>
  );
}
