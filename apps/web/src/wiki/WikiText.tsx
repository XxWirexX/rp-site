import type { ReactNode } from 'react';

/**
 * Le texte d'une page wiki, sans HTML injecté :
 *   # Titre  ## Sous-titre  ### Petit titre
 *   - élément de liste
 *   **gras**  *italique*  [[Autre page]]
 * Un paragraphe = des lignes séparées par une ligne vide.
 */
const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[\[[^[\]\n]{1,80}\]\])/g;

export const WIKI_HELP = '# Titre  ## Sous-titre  - liste  **gras**  *italique*  [[Autre page]]';

type LinkProps = { exists: (title: string) => boolean; onLink: (title: string) => void };

function inline(text: string, { exists, onLink }: LinkProps): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (!part) return null;
    if (part.startsWith('[[') && part.endsWith(']]')) {
      const title = part.slice(2, -2).trim();
      const ok = exists(title);
      return (
        <button
          key={i}
          type="button"
          onClick={() => onLink(title)}
          className={`underline decoration-dotted underline-offset-2 ${ok ? 'text-amber-400 hover:text-amber-300' : 'text-red-400/80 hover:text-red-300'}`}
          title={ok ? undefined : 'Cette page n’existe pas encore'}
        >
          {title}
        </button>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return <span key={i}>{part}</span>;
  });
}

export function WikiText({ text, ...links }: { text: string } & LinkProps) {
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) blocks.push(<p key={blocks.length} className="whitespace-pre-wrap">{inline(para.join('\n'), links)}</p>);
    if (list.length)
      blocks.push(
        <ul key={blocks.length} className="list-disc space-y-1 pl-6">
          {list.map((item, i) => (
            <li key={i}>{inline(item, links)}</li>
          ))}
        </ul>,
      );
    para = [];
    list = [];
  };
  for (const line of text.split('\n')) {
    const heading = /^(#{1,3})\s+(.*)$/.exec(line);
    const item = /^\s*[-*]\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      const level = heading[1]!.length;
      const cls = level === 1 ? 'text-2xl font-semibold pt-2' : level === 2 ? 'text-xl font-semibold pt-2' : 'text-lg font-semibold';
      blocks.push(
        <p key={blocks.length} role="heading" aria-level={level + 1} className={cls}>
          {inline(heading[2]!, links)}
        </p>,
      );
    } else if (item) {
      if (para.length) flush();
      list.push(item[1]!);
    } else if (!line.trim()) {
      flush();
    } else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return <div className="space-y-3 leading-relaxed text-stone-200">{blocks}</div>;
}
