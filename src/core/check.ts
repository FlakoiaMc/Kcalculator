import type { AiLine } from './ai.ts';
import { nameKey } from './match.ts';

/** Ce que l'appli contrôle elle-même dans la lecture d'une photo, avant d'en remplir l'entrée (I18). */

/** Une ligne à noter. `rank` : sa place dans la réponse, le lien avec ses alternatives (I10). */
export interface TidyLine {
  rank: number;
  line: AiLine;
  foodId: number | null;
}

const identity = ({ nom, etat, marque }: AiLine) => [nameKey(nom), etat, nameKey(marque)].join('|');

/** Un poids nul se retire ; le même aliment deux fois devient une ligne, à la place de la première. */
export function tidyLines(lines: readonly AiLine[], foodIds: readonly (number | null)[]): TidyLine[] {
  const kept = new Map<string, TidyLine>();
  for (const [rank, line] of lines.entries()) {
    if (!(line.grammes > 0) && !(line.quantite > 0)) continue;
    const foodId = foodIds[rank] ?? null;
    // Sans poids, une ligne ne s'ajoute à aucune autre : le total serait faux.
    const key = line.grammes > 0 ? `${foodId ?? identity(line)}` : `seule ${rank}`;
    const twin = kept.get(key);
    kept.set(key, twin ? { ...twin, line: joined(twin.line, line) } : { rank, line, foodId });
  }
  return [...kept.values()];
}

function joined(a: AiLine, b: AiLine): AiLine {
  const grammes = a.grammes + b.grammes;
  const origine = a.origine === b.origine ? a.origine : 'vue';
  return a.unite === b.unite && a.quantite > 0 && b.quantite > 0
    ? { ...a, grammes, origine, quantite: a.quantite + b.quantite }
    : { ...a, grammes, origine, quantite: grammes, unite: 'g' };
}

/** Pour chaque ligne relue, le rang de la première lecture dont elle garde l'aliment ; null : à chercher dans la base. */
export const keptFrom = (first: readonly AiLine[], second: readonly AiLine[]): (number | null)[] =>
  second.map((line) => {
    const before = first[line.ligne - 1];
    return before && identity(before) === identity(line) ? line.ligne - 1 : null;
  });
