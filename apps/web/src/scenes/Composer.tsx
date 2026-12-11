import { parseDice, type Character, type CreatePostInput, type Post } from '@kataru/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { fetchCharacters } from '../universe/api';
import { inputClass } from '../auth/Field';
import { signalTyping } from '../realtime/useSceneRealtime';
import { createPost, type Channel } from './api';
import { FORMAT_HELP } from './RichText';

/** `/roll 2d6+3 Esquive` → { formula: '2d6+3', label: 'Esquive' }, sinon null. */
function readRoll(text: string): { formula: string; label: string } | null {
  const m = /^\/(?:roll|r)\s+(\S+)\s*(.*)$/is.exec(text.trim());
  return m ? { formula: m[1]!, label: m[2]!.trim() } : null;
}

/** Valeurs spéciales du sélecteur « En tant que » (staff). */
const NARRATOR = '__narrator';
const NPC = '__npc';
const isPersona = (id: string) => id === NARRATOR || id === NPC;

/** Le `@début de nom` juste avant le curseur, s'il y en a un. */
function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const m = /(^|\s)@([^@\n]{0,30})$/u.exec(text.slice(0, caret));
  return m ? { start: caret - m[2]!.length - 1, query: m[2]!.toLocaleLowerCase('fr') } : null;
}

/**
 * La zone d'écriture. Dans le récit : on écrit en tant que perso, `/roll 1d100`
 * lance les dés. Dans les coulisses : on écrit en HRP. Ctrl+Entrée envoie.
 * Le brouillon est gardé dans le navigateur, par scène et par onglet.
 */
export function Composer({
  sceneId,
  channel,
  playable,
  activeId,
  isStaff = false,
  disabled,
  onPosted,
}: {
  sceneId: string;
  channel: Channel;
  playable: Character[];
  activeId: string | null;
  /** Le staff peut aussi écrire en narrateur ou au nom d'un PNJ. */
  isStaff?: boolean;
  disabled?: string;
  onPosted: (p: Post) => void;
}) {
  const draftKey = `kataru:draft:${sceneId}:${channel}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) ?? '');
  const [characterId, setCharacterId] = useState(playable.find((c) => c.id === activeId)?.id ?? playable[0]?.id ?? (isStaff ? NARRATOR : ''));
  const [npcName, setNpcName] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  // Les persos qu'on peut mentionner : l'annuaire (déjà en cache la plupart du temps).
  const directory = useQuery({ queryKey: ['characters', 'all'], queryFn: fetchCharacters, staleTime: 60_000 });
  const mention = mentionQuery(text, caret);
  const suggestions = mention
    ? (directory.data ?? [])
        .filter((c) => c.status === 'active' && c.name.toLocaleLowerCase('fr').startsWith(mention.query))
        .slice(0, 6)
    : [];

  function insertMention(name: string) {
    if (!mention) return;
    const next = `${text.slice(0, mention.start)}@${name} ${text.slice(caret)}`;
    const pos = mention.start + name.length + 2;
    setText(next);
    setCaret(pos);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(pos, pos);
    });
  }

  useEffect(() => {
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  }, [draftKey, text]);

  const roll = channel === 'story' ? readRoll(text) : null;
  const badFormula = roll !== null && parseDice(roll.formula) === null;

  const send = useMutation({
    mutationFn: () => {
      let input: CreatePostInput;
      if (roll) input = { kind: 'roll', formula: roll.formula, label: roll.label, characterId: isPersona(characterId) ? null : characterId || null };
      else if (channel === 'ooc') input = { kind: 'ooc', body: text };
      else if (characterId === NARRATOR) input = { kind: 'narration', npcName: null, body: text };
      else if (characterId === NPC) input = { kind: 'narration', npcName: npcName.trim(), body: text };
      else input = { kind: 'ic', characterId, body: text };
      return createPost(sceneId, input);
    },
    onSuccess: (p) => {
      setText('');
      onPosted(p);
    },
  });

  const needsCharacter = channel === 'story' && !roll && (!characterId || (characterId === NPC && !npcName.trim()));
  const canSend = text.trim() && !needsCharacter && !badFormula && !send.isPending;

  function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (canSend) send.mutate();
  }
  function onKeyDown(e: KeyboardEvent) {
    // Tab : prend la première suggestion de mention.
    if (e.key === 'Tab' && suggestions[0]) {
      e.preventDefault();
      insertMention(suggestions[0].name);
      return;
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSubmit();
  }

  if (disabled) return <p className="rounded border border-stone-800 p-3 text-sm text-stone-500">{disabled}</p>;

  const current = playable.find((c) => c.id === characterId);
  return (
    <form onSubmit={onSubmit} className="space-y-2 rounded-lg border border-stone-800 p-3">
      {channel === 'story' && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-stone-400">En tant que</span>
          {playable.length === 0 && !isStaff ? (
            <span className="text-stone-400">
              aucun perso jouable : il te faut un perso validé par le staff (onglet « Mes persos »). En attendant, les coulisses sont ouvertes.
            </span>
          ) : (
            <select
              value={characterId}
              onChange={(e) => setCharacterId(e.target.value)}
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
              style={current?.color ? { color: current.color } : undefined}
            >
              {playable.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              {isStaff && (
                <optgroup label="Staff">
                  <option value={NARRATOR}>Narrateur</option>
                  <option value={NPC}>Un PNJ…</option>
                </optgroup>
              )}
            </select>
          )}
          {characterId === NPC && (
            <input
              value={npcName}
              onChange={(e) => setNpcName(e.target.value)}
              maxLength={80}
              placeholder="Nom du PNJ (ex. Le tavernier)"
              className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
            />
          )}
        </div>
      )}
      <textarea
        ref={area}
        rows={4}
        value={text}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onChange={(e) => {
          setText(e.target.value);
          setCaret(e.target.selectionStart);
          if (e.target.value.trim() && !readRoll(e.target.value))
            signalTyping(sceneId, channel, channel === 'story' && !isPersona(characterId) ? characterId || null : null);
        }}
        onKeyDown={onKeyDown}
        placeholder={
          channel === 'story'
            ? 'Écris ce que fait et dit ton perso… (@Nom pour mentionner un perso)'
            : 'Message hors RP pour les autres joueurs…'
        }
        className={inputClass}
      />
      {suggestions.length > 0 && (
        <ul className="flex flex-wrap gap-1 text-sm" aria-label="Mentionner un perso">
          {suggestions.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => insertMention(c.name)}
                className={`rounded border px-2 py-0.5 ${i === 0 ? 'border-amber-600' : 'border-stone-700'} hover:border-amber-500`}
                style={c.color ? { color: c.color } : undefined}
              >
                @{c.name}
                {i === 0 && <span className="ml-1 text-xs text-stone-500">Tab</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-stone-500">
          {channel === 'story' ? FORMAT_HELP : 'Les coulisses : organisation, questions, HRP.'} · Ctrl+Entrée pour envoyer
        </p>
        <button disabled={!canSend} className="rounded bg-amber-600 px-4 py-1 font-semibold text-stone-950 hover:bg-amber-500 disabled:opacity-50">
          {roll ? 'Lancer les dés' : 'Envoyer'}
        </button>
      </div>
      {badFormula && <p className="text-sm text-red-400">Formule de dés invalide (ex. /roll 1d100, /roll 2d6+3 Esquive)</p>}
      {send.isError && <p className="text-sm text-red-400">{send.error.message}</p>}
    </form>
  );
}
