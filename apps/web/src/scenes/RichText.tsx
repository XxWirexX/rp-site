import type { CharacterBrief } from '@kataru/shared';
import type { ReactNode } from 'react';

/**
 * Mise en forme du RP, sans HTML (rien n'est injecté tel quel : pas de XSS) :
 *   « Bonjour » ou "Bonjour"  → dialogue
 *   *il sourit*               → action
 *   ~que veut-il ?~           → pensée
 *   **important**             → gras
 *   @Naruto                   → mention (surlignée si le serveur l'a reconnue)
 */
const TOKEN = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|~[^~\n]+~|«[^»\n]*»|"[^"\n]+")/g;

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Surligne les mentions reconnues (`@Nom`) dans un bout de texte. */
function withMentions(text: string, mentions: CharacterBrief[]): ReactNode {
  if (mentions.length === 0 || !text.includes('@')) return text;
  const names = mentions.map((m) => m.name).sort((a, b) => b.length - a.length);
  const re = new RegExp(`(@(?:${names.map(escape).join('|')}))(?![\\p{L}\\p{N}_-])`, 'giu');
  return text.split(re).map((part, i) => {
    if (i % 2 === 0) return part;
    const m = mentions.find((c) => `@${c.name}`.toLocaleLowerCase('fr') === part.toLocaleLowerCase('fr'));
    return (
      <span key={i} className="rounded bg-amber-900/40 px-0.5 font-medium" style={m?.color ? { color: m.color } : undefined}>
        {part}
      </span>
    );
  });
}

function renderLine(line: string, color: string | null, mentions: CharacterBrief[]): ReactNode[] {
  const m = (t: string) => withMentions(t, mentions);
  return line.split(TOKEN).map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{m(part.slice(2, -2))}</strong>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={i} className="text-stone-300">{m(part.slice(1, -1))}</em>;
    if (part.startsWith('~') && part.endsWith('~') && part.length > 2)
      return <em key={i} className="text-stone-400">{m(part.slice(1, -1))}</em>;
    if ((part.startsWith('«') && part.endsWith('»')) || (part.startsWith('"') && part.endsWith('"') && part.length > 1))
      return (
        <span key={i} className="font-medium" style={{ color: color ?? '#fcd34d' }}>
          {m(part)}
        </span>
      );
    return <span key={i}>{m(part)}</span>;
  });
}

/** `plain` : texte HRP (pas de mise en forme RP), seules les mentions ressortent. */
export function RichText({ text, color = null, mentions = [], plain = false }: { text: string; color?: string | null; mentions?: CharacterBrief[]; plain?: boolean }) {
  return (
    <div className={`space-y-2 leading-relaxed ${plain ? 'text-stone-300' : 'text-stone-200'}`}>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="whitespace-pre-wrap break-words">
          {plain ? withMentions(para, mentions) : renderLine(para, color, mentions)}
        </p>
      ))}
    </div>
  );
}

export const FORMAT_HELP = '« dialogue »  *action*  ~pensée~  **gras**  @Perso  ·  /roll 1d100 Esquive';
