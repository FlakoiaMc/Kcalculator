import { fmt } from '../../core/format.ts';
import { fold } from '../../core/search.ts';

/** Chaque mot tapé doit être dans le nom, sans accents ni casse (C7). */
export function matching<T extends { name: string }>(setups: readonly T[], query: string): T[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return setups.filter(({ name }) => words.every((word) => fold(name).includes(word)));
}

/** L'écart d'un objectif, en mots. */
export function deltaText(delta: number): string {
  if (delta === 0) return 'Autant que ta dépense';
  return `${fmt(Math.abs(delta) * 100)}\u00a0% ${delta < 0 ? 'sous' : 'au-dessus de'} ta dépense`;
}
