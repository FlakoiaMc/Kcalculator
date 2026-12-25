/** Les étapes d'une recette de la bibliothèque (R14) : le texte du site, coupé en étapes, et sa traduction rangée à côté, dans le même Cache (D16). */
import { recipeCache } from './shelf.ts';

/** Une case ou une puce, puis « STEP 1 », « Step 3: », « 1. », « 2) », « 2 » seul sur sa ligne. Ni « 1.5 litre », ni « 10-15 minutes ». */
const MARK = /^[\s\u200b▢•*–-]*(?:step\s*\d+\s*[.):-]*|\d{1,2}\s*(?:[.):](?!\d)|$))?\s*/i;
/** Un point suivi d'une majuscule : « approx. 5 minutes » ne se coupe pas. */
const SENTENCE = /(?<=[.!?])\s+(?=[A-Z])/;

/** Une ligne du site, une étape ; écrit d'un seul bloc, une phrase, une étape. */
export function stepsOf(text: string): string[] {
  const lines = text.split(/[\r\n]+/).map((line) => line.replace(MARK, '').trim()).filter(Boolean);
  return lines.length === 1 ? lines[0]!.split(SENTENCE) : lines;
}

/** Une clé du Cache, jamais une page à demander. */
const addressOf = (id: string) => `https://www.themealdb.com/etapes/${id}`;

/** La traduction déjà faite. null : pas encore, illisible, ou faite d'un texte que le site a changé depuis. */
export async function keptSteps(id: string, english: string): Promise<string[] | null> {
  const kept = await (await recipeCache())?.match(addressOf(id));
  try {
    const { from, steps } = (await kept?.json()) as { from: string; steps: string[] };
    return from === english ? steps : null;
  } catch {
    return null;
  }
}

export async function keepSteps(id: string, english: string, steps: readonly string[]): Promise<void> {
  await (await recipeCache())?.put(addressOf(id), Response.json({ from: english, steps }));
}
