import type { ReactNode } from 'react';

/**
 * Mise en forme du RP, sans HTML (rien n'est injecté tel quel : pas de XSS) :
 *   « Bonjour » ou "Bonjour"  → dialogue
 *   *il sourit*               → action
 *   ~que veut-il ?~           → pensée
 *   **important**             → gras
 */
const TOKEN = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|~[^~\n]+~|«[^»\n]*»|"[^"\n]+")/g;

function renderLine(line: string, color: string | null): ReactNode[] {
  return line.split(TOKEN).map((part, i) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) return <em key={i} className="text-stone-300">{part.slice(1, -1)}</em>;
    if (part.startsWith('~') && part.endsWith('~') && part.length > 2)
      return <em key={i} className="text-stone-400">{part.slice(1, -1)}</em>;
    if ((part.startsWith('«') && part.endsWith('»')) || (part.startsWith('"') && part.endsWith('"') && part.length > 1))
      return (
        <span key={i} className="font-medium" style={{ color: color ?? '#fcd34d' }}>
          {part}
        </span>
      );
    return part;
  });
}

export function RichText({ text, color = null }: { text: string; color?: string | null }) {
  return (
    <div className="space-y-2 leading-relaxed text-stone-200">
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="whitespace-pre-wrap break-words">
          {renderLine(para, color)}
        </p>
      ))}
    </div>
  );
}

export const FORMAT_HELP = '« dialogue »  *action*  ~pensée~  **gras**  ·  /roll 1d100 Esquive';
