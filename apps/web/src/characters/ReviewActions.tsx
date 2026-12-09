import type { Character, ReviewDecisionInput } from '@kataru/shared';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { inputClass } from '../auth/Field';
import { reviewCharacter } from '../universe/api';

/** Les boutons du staff sur une candidature soumise ou des modifications proposées. */
export function ReviewActions({ character, onDone }: { character: Character; onDone: (c: Character) => void }) {
  const [comment, setComment] = useState('');
  const isChanges = character.reviewStatus === 'approved';
  const review = useMutation({
    mutationFn: (decision: ReviewDecisionInput['decision']) =>
      reviewCharacter(character.id, { decision, comment: comment.trim() || undefined }),
    onSuccess: (c) => {
      setComment('');
      onDone(c);
    },
  });

  return (
    <section className="space-y-2 rounded border border-amber-900 bg-amber-950/30 p-3">
      <h3 className="font-semibold text-amber-300">
        {isChanges ? 'Modifications de fiche à valider' : 'Candidature à valider'}
      </h3>
      <textarea
        rows={3}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Commentaire pour le joueur (obligatoire pour demander des modifications ou refuser)"
        className={inputClass}
      />
      <div className="flex flex-wrap gap-2">
        <button
          disabled={review.isPending}
          onClick={() => review.mutate('approve')}
          className="rounded bg-emerald-600 px-3 py-1 font-semibold text-stone-950 hover:bg-emerald-500 disabled:opacity-50"
        >
          Valider
        </button>
        {!isChanges && (
          <button
            disabled={review.isPending || !comment.trim()}
            onClick={() => review.mutate('request_changes')}
            className="rounded border border-amber-600 px-3 py-1 text-amber-300 hover:bg-amber-950 disabled:opacity-50"
          >
            Demander des modifications
          </button>
        )}
        <button
          disabled={review.isPending || !comment.trim()}
          onClick={() => review.mutate('reject')}
          className="rounded border border-red-700 px-3 py-1 text-red-300 hover:bg-red-950 disabled:opacity-50"
        >
          Refuser
        </button>
      </div>
      {review.isError && <p className="text-sm text-red-400">{review.error.message}</p>}
    </section>
  );
}
