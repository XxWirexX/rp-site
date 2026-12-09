import type { Character } from '@kataru/shared';

/** Avatar rond d'un perso, ou son initiale sur sa couleur. */
export function CharacterAvatar({ character, size = 'h-10 w-10' }: { character: Pick<Character, 'name' | 'avatarUrl' | 'color'>; size?: string }) {
  if (character.avatarUrl) {
    return <img src={character.avatarUrl} alt="" className={`${size} shrink-0 rounded-full object-cover`} />;
  }
  return (
    <div
      className={`${size} grid shrink-0 place-items-center rounded-full font-bold text-stone-950`}
      style={{ backgroundColor: character.color ?? '#a8a29e' }}
    >
      {character.name.slice(0, 1).toUpperCase()}
    </div>
  );
}
