import { type Meal, readMeals } from './library.ts';

/**
 * La bibliothèque sur l'iPhone (D16) : les réponses de TheMealDB telles quelles, une par lettre, dans un Cache à part. Ni la base, ni
 * l'export n'en ont rien. Perdue, elle se retélécharge.
 */
export const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];
const CACHE = 'kcal-recettes';
/** Une réponse se relit une fois par mois au plus (R8). */
const FRESH = 30 * 24 * 60 * 60 * 1000;
const addressOf = (letter: string) => `https://www.themealdb.com/api/json/v1/1/search.php?f=${letter}`;

/** Absent hors d'une page sûre : l'appli marche alors sans bibliothèque. */
export const recipeCache = async () => ('caches' in globalThis ? caches.open(CACHE) : undefined);

/** Les recettes d'une lettre déjà rangée. `stale` : à relire, quand il y aura du réseau. null : pas encore là, ou illisible. */
export async function readLetter(letter: string, now = Date.now()): Promise<{ meals: Meal[]; stale: boolean } | null> {
  const files = await recipeCache();
  const kept = await files?.match(addressOf(letter));
  if (!kept) return null;
  try {
    return { meals: readMeals(await kept.json()), stale: now - Number(kept.headers.get('read-at')) > FRESH };
  } catch {
    await files!.delete(addressOf(letter));
    return null;
  }
}

/** Cette lettre est-elle là, et de ce mois ? Sans la lire. */
export async function hasLetter(letter: string, now = Date.now()): Promise<boolean> {
  const kept = await (await recipeCache())?.match(addressOf(letter));
  return !!kept && now - Number(kept.headers.get('read-at')) <= FRESH;
}

/** Demande une lettre et la range. Lève sans réseau, ou si la réponse n'en est pas une. */
export async function fetchLetter(letter: string): Promise<Meal[]> {
  const response = await fetch(addressOf(letter), { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`TheMealDB : ${response.status}`);
  const text = await response.text();
  const meals = readMeals(JSON.parse(text));
  await (await recipeCache())?.put(addressOf(letter), new Response(text, { headers: { 'read-at': String(Date.now()) } }));
  return meals;
}
