import { needsKey } from '../ai.ts';
import { openSheet } from '../nav.ts';

/** « Détailler avec Claude » (A20) : une correction (I14) dont la phrase est déjà écrite. */
const START = 'Décompose ';
const phraseFor = (name?: string) => `${START}${name ? `« ${name} »` : 'ce plat'} en ses aliments, pour le même poids total.`;
/** Réécrite, elle demande toujours la même chose : le plat s'en va, ses aliments arrivent. */
export const isDetail = (phrase: string): boolean => phrase.startsWith(START);

let suggested = '';
/** Ce que la feuille « Corriger » trouve déjà écrit en s'ouvrant. */
export const suggestion = (): string => suggested;

/** `name` : le plat, quand il n'est pas seul dans son repas. */
export function detailWithClaude(entryId: number, name?: string): void {
  if (!needsKey('detail')) return;
  suggested = phraseFor(name);
  openSheet({ name: 'correction', entryId }); // la feuille naît ici même : elle a déjà lu la phrase
  suggested = '';
}
