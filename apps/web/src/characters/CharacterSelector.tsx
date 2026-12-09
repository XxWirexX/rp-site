import type { Character } from '@kataru/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { selectCharacter } from '../universe/api';
import { CharacterAvatar } from './CharacterAvatar';

/**
 * Le sélecteur de perso : choisit sous quel perso j'écris. Le choix est gardé
 * côté serveur, il suit donc le joueur d'un appareil à l'autre.
 */
export function CharacterSelector({ mine, activeId }: { mine: Character[]; activeId: string | null }) {
  const queryClient = useQueryClient();
  const select = useMutation({
    mutationFn: selectCharacter,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['universe'] }),
  });
  const playable = mine.filter((c) => c.status === 'active' && c.reviewStatus === 'approved');
  const active = playable.find((c) => c.id === activeId);

  if (playable.length === 0) return <span className="text-sm text-stone-500">Aucun perso actif</span>;

  return (
    <label className="flex items-center gap-2 text-sm">
      {active ? <CharacterAvatar character={active} size="h-8 w-8" /> : <span className="h-8 w-8 rounded-full bg-stone-800" />}
      <span className="sr-only">Perso actif</span>
      <select
        value={activeId ?? ''}
        disabled={select.isPending}
        onChange={(e) => select.mutate(e.target.value || null)}
        className="rounded border border-stone-700 bg-stone-900 px-2 py-1"
        style={active?.color ? { color: active.color } : undefined}
      >
        <option value="">(aucun perso)</option>
        {playable.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
