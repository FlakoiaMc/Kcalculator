import type { AiLine } from '../core/ai.ts';
import { lineNumber, unitOf } from '../core/diff.ts';
import { candidates, sure } from '../core/match.ts';
import type { Hit, Prepared } from '../core/search.ts';
import type { EntryLine, FoodItem } from '../core/types.ts';
import { knownChoice } from '../db/analysis.ts';
import type { Db } from '../db/db.ts';
import { recentFoodIds } from '../db/foods.ts';
import { readChoice } from './answers.ts';
import type { AiAnswer } from './client.ts';

/** Ce que reçoit l'IA pour corriger (I14) : les lignes numérotées, puis la phrase. Ni calories, ni date. */
export function correctionText(lines: readonly EntryLine[], phrase: string): string {
  const listed = lines.map((line) => {
    const weight = line.basis === 'piece' ? 'inconnus' : Math.round(line.quantity * line.unit_amount * 10) / 10;
    return `${lineNumber(line)}. ${line.name} ; quantité : ${Math.round(line.quantity * 100) / 100} ; unité : ${unitOf(line)} ; grammes : ${weight}`;
  });
  return `Lignes actuelles :\n${listed.join('\n')}\n\nCorrection demandée : ${phrase}`;
}

/** L'aliment d'une ligne. `hits` : rien ne l'assure, c'est le premier de ces candidats ; Claude les départagera (I7). */
export interface Match {
  foodId: number | null;
  hits?: readonly Hit<FoodItem>[];
}

/** L'aliment de chaque ligne sans aucun appel, dans l'ordre d'I6 : choix mémorisé, produit de la marque, recherche. */
export async function matchFoods(db: Db, lignes: readonly AiLine[], foods: readonly Prepared<FoodItem>[]): Promise<Match[]> {
  const used = new Set(await recentFoodIds(db, -1));
  const found: Match[] = [];
  for (const line of lignes) {
    const known = await knownChoice(db, line);
    if (known !== null) {
      found.push({ foodId: known });
      continue;
    }
    await new Promise((resolve) => setTimeout(resolve)); // douze lignes d'affilée figeraient l'écran
    const hits = candidates(line, foods, used);
    const certain = sure(line, hits);
    found.push(certain || !hits.length ? { foodId: certain?.id ?? null } : { foodId: hits[0]!.item.id, hits });
  }
  return found;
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

/** Les lignes incertaines partent en un seul appel (I7) ; s'il échoue, le premier candidat. null : aucun ne convient (I11). */
export async function chooseFoods(
  lignes: readonly AiLine[],
  matches: readonly Match[],
  askFor: (text: string) => Promise<AiAnswer>,
): Promise<(number | null)[]> {
  const found = matches.map(({ foodId }) => foodId);
  const asked = matches.flatMap(({ hits }, i) => (hits ? [{ number: i + 1, line: lignes[i]!, hits }] : []));
  if (!asked.length) return found;
  try {
    const { choix } = readChoice((await askFor(choiceText(asked))).json);
    for (const { number, hits } of asked) {
      const pick = choix.find(({ ligne }) => ligne === number)?.candidat ?? 0;
      found[number - 1] = hits[pick - 1]?.item.id ?? null;
    }
  } catch {
    // Le premier candidat est déjà en place.
  }
  return found;
}
