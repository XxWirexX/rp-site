import type { ReactNode } from 'react';
import { RichText } from '../scenes/RichText';

export type GuideGo = { world: () => void; newCharacter: () => void; hrp: () => void; wiki: () => void };

function Step({ n, title, children, action }: { n: number; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-600 font-semibold text-stone-950">{n}</span>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="text-lg font-semibold">{title}</h3>
        <div className="space-y-2 text-stone-300">{children}</div>
        {action}
      </div>
    </li>
  );
}

const btn = 'rounded bg-amber-600 px-3 py-1 text-sm font-semibold text-stone-950 hover:bg-amber-500';

/** Un exemple de post : ce qu'on tape, et ce que ça donne. */
function Example({ source }: { source: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded border border-stone-800 bg-stone-900/60 p-3">
        <p className="mb-1 text-xs uppercase tracking-wide text-stone-500">Tu tapes</p>
        <pre className="whitespace-pre-wrap font-mono text-sm text-stone-300">{source}</pre>
      </div>
      <div className="rounded border border-stone-800 p-3">
        <p className="mb-1 text-xs uppercase tracking-wide text-stone-500">Ça donne</p>
        <RichText text={source} color="#f59e0b" />
      </div>
    </div>
  );
}

/**
 * Le guide du joueur : comment on joue sur Kataru, de A à Z, avec des
 * exemples de mise en forme rendus en vrai.
 */
export function GuidePanel({ universeName, go }: { universeName: string; go: GuideGo }) {
  return (
    <article className="space-y-8 rounded-lg border border-stone-800 p-5 sm:p-8">
      <header className="space-y-2">
        <h2 className="text-3xl font-semibold">Guide du joueur</h2>
        <p className="text-stone-400">
          Kataru remplace le serveur Discord de ton RP : au lieu de salons, le monde de <strong className="text-stone-200">{universeName}</strong> est découpé en
          lieux, et on y joue des scènes. Voici comment ça marche, en cinq étapes.
        </p>
      </header>

      <ol className="space-y-8">
        <Step n={1} title="Crée ton perso" action={<button onClick={go.newCharacter} className={btn}>Créer un perso</button>}>
          <p>
            Dans <strong>Mes persos</strong>, remplis la fiche demandée par le staff (nom, histoire, capacités…). Elle s’enregistre en brouillon : rien ne presse.
          </p>
          <p>Quand elle est prête, clique sur « Soumettre » : le staff la relit, peut te demander des modifications, puis la valide. Tu es notifié à chaque étape.</p>
        </Step>

        <Step n={2} title="Trouve une scène" action={<button onClick={go.world} className={btn}>Voir les lieux</button>}>
          <p>
            Une <strong>scène</strong>, c’est un moment de RP entre quelques persos, dans un lieu (« Konoha › Ichiraku », « La taverne du port »…). Ouvre{' '}
            <strong>Lieux et scènes</strong>, choisis un endroit et regarde les scènes en cours.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Scène ouverte</strong> : tout le monde peut la rejoindre, il suffit d’y écrire.
            </li>
            <li>
              <strong>Scène privée</strong> : seulement sur invitation de son créateur.
            </li>
            <li>Personne ne joue où tu veux aller ? Ouvre ta propre scène avec « Ouvrir une scène ».</li>
          </ul>
        </Step>

        <Step n={3} title="Écris ton post">
          <p>
            En bas de la scène, choisis <strong>en tant que</strong> quel perso tu écris, puis raconte ce qu’il dit et fait. Ton premier post te fait entrer dans
            la scène. Quelques codes de mise en forme :
          </p>
          <Example source={'*Naruto pose ses baguettes et se tourne vers Sasuke.*\n« On fait la course jusqu’au terrain d’entraînement ? »\n~Il ne refusera jamais un défi…~'} />
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>
              <code className="text-amber-300">*action*</code> pour ce que fait ton perso, <code className="text-amber-300">« dialogue »</code> (ou entre
              guillemets droits) pour ce qu’il dit, <code className="text-amber-300">~pensée~</code> pour ce qu’il pense, <code className="text-amber-300">**gras**</code>.
            </li>
            <li>
              <code className="text-amber-300">@Nom du perso</code> mentionne un perso : son joueur est prévenu.
            </li>
            <li>
              <code className="text-amber-300">/roll 1d100 Esquive</code> lance des dés, tirés par le serveur : personne ne peut tricher ni modifier le résultat.
            </li>
          </ul>
        </Step>

        <Step n={4} title="Récit ou coulisses ?">
          <p>
            Chaque scène a deux fils. Le <strong>Récit</strong>, c’est le RP lui-même, écrit par les persos. Les <strong>Coulisses (HRP)</strong>, c’est pour
            parler entre joueurs : s’organiser, poser une question, prévenir qu’on répond ce soir.
          </p>
          <p>
            Pour le reste de la vie hors RP : les <strong>Salons HRP</strong> (annonces du staff, discussion générale) et les <strong>Messages</strong> privés.
          </p>
          <div className="flex flex-wrap gap-2">
            <button onClick={go.hrp} className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500">
              Salons HRP
            </button>
            <button onClick={go.wiki} className="rounded border border-stone-700 px-3 py-1 text-sm hover:border-stone-500">
              Lire le wiki de l’univers
            </button>
          </div>
        </Step>

        <Step n={5} title="Joue à ton rythme">
          <p>
            Pas besoin d’être là en même temps : on répond quand on peut. Les posts des autres arrivent en direct si tu es connecté, et l’
            <strong>Accueil</strong> te montre les scènes où c’est <strong>à toi de répondre</strong>.
          </p>
          <p>Ton brouillon est gardé si tu fermes la page. Tu peux modifier ou supprimer tes posts après coup.</p>
        </Step>
      </ol>
    </article>
  );
}
