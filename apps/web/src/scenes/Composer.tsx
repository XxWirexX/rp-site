import { parseDice, type Character, type CreatePostInput, type Post } from '@kataru/shared';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { inputClass } from '../auth/Field';
import { signalTyping } from '../realtime/useSceneRealtime';
import { createPost, type Channel } from './api';
import { FORMAT_HELP } from './RichText';

/** `/roll 2d6+3 Esquive` → { formula: '2d6+3', label: 'Esquive' }, sinon null. */
function readRoll(text: string): { formula: string; label: string } | null {
  const m = /^\/(?:roll|r)\s+(\S+)\s*(.*)$/is.exec(text.trim());
  return m ? { formula: m[1]!, label: m[2]!.trim() } : null;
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
  disabled,
  onPosted,
}: {
  sceneId: string;
  channel: Channel;
  playable: Character[];
  activeId: string | null;
  disabled?: string;
  onPosted: (p: Post) => void;
}) {
  const draftKey = `kataru:draft:${sceneId}:${channel}`;
  const [text, setText] = useState(() => localStorage.getItem(draftKey) ?? '');
  const [characterId, setCharacterId] = useState(playable.find((c) => c.id === activeId)?.id ?? playable[0]?.id ?? '');

  useEffect(() => {
    if (text) localStorage.setItem(draftKey, text);
    else localStorage.removeItem(draftKey);
  }, [draftKey, text]);

  const roll = channel === 'story' ? readRoll(text) : null;
  const badFormula = roll !== null && parseDice(roll.formula) === null;

  const send = useMutation({
    mutationFn: () => {
      let input: CreatePostInput;
      if (roll) input = { kind: 'roll', formula: roll.formula, label: roll.label, characterId: characterId || null };
      else if (channel === 'ooc') input = { kind: 'ooc', body: text };
      else input = { kind: 'ic', characterId, body: text };
      return createPost(sceneId, input);
    },
    onSuccess: (p) => {
      setText('');
      onPosted(p);
    },
  });

  const needsCharacter = channel === 'story' && !roll && !characterId;
  const canSend = text.trim() && !needsCharacter && !badFormula && !send.isPending;

  function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (canSend) send.mutate();
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSubmit();
  }

  if (disabled) return <p className="rounded border border-stone-800 p-3 text-sm text-stone-500">{disabled}</p>;

  const current = playable.find((c) => c.id === characterId);
  return (
    <form onSubmit={onSubmit} className="space-y-2 rounded-lg border border-stone-800 p-3">
      {channel === 'story' && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-stone-400">En tant que</span>
          {playable.length === 0 ? (
            <span className="text-stone-500">aucun perso validé et actif</span>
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
            </select>
          )}
        </div>
      )}
      <textarea
        rows={4}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value.trim() && !readRoll(e.target.value)) signalTyping(sceneId, channel, channel === 'story' ? characterId || null : null);
        }}
        onKeyDown={onKeyDown}
        placeholder={channel === 'story' ? 'Écris ton post…' : 'Message hors RP pour les autres joueurs…'}
        className={inputClass}
      />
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
