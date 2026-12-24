import type { AiAnalysis, AiLine } from '../core/ai.ts';
import { lineNumber, unitOf } from '../core/diff.ts';
import { candidates, sure } from '../core/match.ts';
import type { Hit, Prepared } from '../core/search.ts';
import type { EntryLine, FoodItem } from '../core/types.ts';
import { knownChoice } from '../db/analysis.ts';
import type { Db } from '../db/db.ts';
import { recentFoodIds } from '../db/foods.ts';
import { readChoice } from './answers.ts';
import type { ask } from './client.ts';

/** Ce que reçoit l'IA pour corriger (I14) : les lignes numérotées, puis la phrase. Ni calories, ni date. */
export function correctionText(lines: readonly EntryLine[], phrase: string): string {
  const listed = lines.map((line) => {
    const weight = line.basis === 'piece' ? 'inconnus' : Math.round(line.quantity * line.unit_amount * 10) / 10;
    return `${lineNumber(line)}. ${line.name} ; quantité : ${Math.round(line.quantity * 100) / 100} ; unité : ${unitOf(line)} ; grammes : ${weight}`;
  });
  return `Lignes actuelles :\n${listed.join('\n')}\n\nCorrection demandée : ${phrase}`;
}

/** Les lignes à départager et leurs candidats, sans calories (I7). */
function choiceText(asked: readonly { number: number; line: AiLine; hits: readonly Hit<FoodItem>[] }[]): string {
  return asked
    .map(({ number, line, hits }) =>
      [
        `Ligne ${number}. ${line.nom} ; état : ${line.etat}${line.marque && ` ; marque : ${line.marque}`}`,
        ...hits.map(({ item }, i) => `  ${i + 1}. ${item.label}`),
      ].join('\n'),
    )
    .join('\n\n');
}

/**
 * L'aliment de chaque ligne, dans l'ordre d'I6 : choix mémorisé, produit de la marque, recherche. Les lignes qui restent
 * partent en un seul appel (I7) ; s'il échoue, le premier candidat. null : aucun ne convient (I11).
 */
export async function findFoods(
  db: Db,
  { lignes }: AiAnalysis,
  foods: readonly Prepared<FoodItem>[],
  askFor: typeof ask,
): Promise<(number | null)[]> {
  const used = new Set(await recentFoodIds(db, -1));
  const found: (number | null)[] = [];
  const asked: { number: number; line: AiLine; hits: Hit<FoodItem>[] }[] = [];
  for (const [rank, line] of lignes.entries()) {
    found[rank] = await knownChoice(db, line);
    if (found[rank] !== null) continue;
    await new Promise((resolve) => setTimeout(resolve)); // douze lignes d'affilée figeraient l'écran
    const hits = candidates(line, foods, used);
    found[rank] = sure(line, hits)?.id ?? null;
    if (found[rank] === null && hits.length) asked.push({ number: rank + 1, line, hits });
  }
  if (!asked.length) return found;
  let pick: (number: number) => number;
  try {
    const { choix } = readChoice((await askFor('choice', { text: choiceText(asked) })).json);
    pick = (number) => choix.find(({ ligne }) => ligne === number)?.candidat ?? 0;
  } catch {
    pick = () => 1;
  }
  for (const { number, hits } of asked) found[number - 1] = hits[pick(number) - 1]?.item.id ?? null;
  return found;
}
