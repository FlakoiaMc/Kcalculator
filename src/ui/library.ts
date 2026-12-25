import { useEffect } from 'react';
import { create } from 'zustand';
import type { Dish } from '../core/dish.ts';
import type { FodmapChoices } from '../core/fodmap.ts';
import type { RecipeCard, RecipeIndex } from '../core/recipeSearch.ts';
import type { Totals } from '../core/types.ts';
import type { Db } from '../db/db.ts';
import { CIQUAL_VERSION } from '../db/ciqual-version.ts';
import { ciqualFoods, myRecipes, starred, type MyRecipe } from '../db/dishes.ts';
import { referenceVersion } from '../db/reference.ts';
import { readState } from '../db/state.ts';
import { fillCupboards } from '../db/stock.ts';
import { classify, classifyReady, indexOf, type Classified, type ClassifyContext } from '../recipes/classify.ts';
import { buildRecipe, type Meal } from '../recipes/library.ts';
import { dishOf } from '../recipes/mine.ts';
import { fetchLetter, hasLetter, LETTERS, readLetter } from '../recipes/shelf.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import { showError } from './errors.ts';
import { foodsNote } from './foods.ts';
import { currentDb, refresh, watch } from './live.ts';
import { useNav } from './nav.ts';
import { whenPackReady } from './pack.ts';

/**
 * Tout ce qui se propose à cuisiner, en mémoire : mes recettes et la bibliothèque (R8, R12, D16). Un seul exemplaire pour la recherche, l'onglet
 * Recettes, le frigo et l'analyse. Rien n'est stocké de ce qui se calcule ici.
 */

/** Une recette, pour une part : de la bibliothèque ou une des miennes. */
export interface ShelfDish extends Dish, Classified {
  /** 'mealdb:53006', 'recipe:12' : ce qu'une entrée garde d'elle (entry.from_recipe). */
  ref: string;
  /** Pour combien de parts elle est écrite. */
  portions: number;
  totals: Totals;
  /** Poids servi d'une part ; null : inconnu. */
  grams: number | null;
  /** L'adresse de sa photo ; null : une des miennes, sans rapport avec la bibliothèque. */
  photo: string | null;
  /** Ma photo, rangée avec celles des repas (D12). */
  photo_file: string | null;
  /** La page d'où elle vient. */
  source: string | null;
  /** Son numéro dans la bibliothèque, pour ses étapes ; null : elle n'en a pas ici. */
  mealId: string | null;
}

export interface Library {
  /** 'waiting' : il manque des lettres, et le réseau avec. */
  state: 'loading' | 'waiting' | 'ready';
  /** Lettres lues, sur 26 (R8). */
  letters: number;
  tables: RecipeTables | null;
  /** Les miennes d'abord, puis la bibliothèque, sans les originales que j'ai modifiées (R12). */
  dishes: readonly ShelfDish[];
  byRef: ReadonlyMap<string, ShelfDish>;
  cards: readonly RecipeCard[];
  index: RecipeIndex;
  /** Les étoilées, les miennes comprises. */
  stars: ReadonlySet<string>;
  /** « Low FODMAP strict », gardé d'une fois sur l'autre (R20), et ce que l'utilisateur écarte ou réadmet (R16). */
  strict: boolean;
  choices: FodmapChoices;
}

const useStore = create<Library>()(() => ({
  ...{ state: 'loading', letters: 0, tables: null, dishes: [], byRef: new Map(), cards: [], index: [] },
  ...{ stars: new Set(), strict: false, choices: {} },
}));

export const libraryNow = (): Library => useStore.getState();

/** Pour un écran : la lit en mémoire dès qu'il s'affiche. `now` : l'onglet Recettes la télécharge sans attendre le pack (R8). */
export function useLibrary(now = false): Library {
  useEffect(() => void (now ? loadLibrary() : readLibrary()), [now]);
  return useStore();
}

/** Une recette par son numéro. undefined : la bibliothèque se lit encore ; null : effacée, ou pas encore téléchargée. */
export const useDish = (ref: string | null): ShelfDish | null | undefined => {
  useEffect(() => void (ref && readLibrary()), [ref]);
  return useStore(({ byRef, state, tables }) => (ref === null ? null : (byRef.get(ref) ?? (state === 'loading' && !tables ? undefined : null))));
};

/** Ses étapes, en anglais, telles que TheMealDB les donne. */
export const mealNow = (id: string): Meal | undefined => meals.get(id);

// ------------------------------------------------------------- Lire, télécharger

let tables: RecipeTables | null = null;
const letters = new Map<string, readonly Meal[]>();
let meals: ReadonlyMap<string, Meal> = new Map();
let stale: string[] = [];
let foods: ClassifyContext['foods'] = new Map();
/** Ces fiches viennent de la table de cette version de l'appli. Celles d'avant servent en attendant : dans la V1, elles n'ont pas de famille (A7, R15). */
let upToDate = false;
let reading: Promise<void> | undefined;

/** Ce qui est déjà sur l'iPhone, une fois par lancement. Sans une lettre, mes recettes se proposent quand même. */
export function readLibrary(): Promise<void> {
  return (reading ??= read().catch((error) => {
    reading = undefined;
    showError(error);
  }));
}

async function read(): Promise<void> {
  // Les recettes se calculent avec les fiches Ciqual : à la toute première ouverture, elles arrivent encore.
  while (foodsNote()) await new Promise((resolve) => setTimeout(resolve, 500));
  const answer = await fetch('recettes.json').catch(() => null); // hors ligne, le service worker l'a (partie 15)
  tables = answer?.ok ? ((await answer.json()) as RecipeTables) : null;
  for (const letter of tables ? LETTERS : []) {
    const kept = await readLetter(letter);
    if (kept) letters.set(letter, kept.meals);
    if (kept?.stale) stale.push(letter);
  }
  const latest = await latestFoods(currentDb());
  upToDate = !!latest;
  foods = latest ?? (await ciqualFoods(currentDb()));
  await startCupboards();
  mine = await readMine(currentDb()); // d'abord : ses choix low FODMAP classent la bibliothèque
  await rebuild();
  watch(readMine, setMine);
  watch(latestFoods, setFoods);
}

/** Les fiches de la table de cette version ; null : déjà en mémoire, ou pas encore recopiées. */
const latestFoods = async (db: Db) => (upToDate || (await referenceVersion(db)) !== CIQUAL_VERSION ? null : ciqualFoods(db));

/** La table vient d'être recopiée : tout se recalcule, une fois. */
function setFoods(latest: ClassifyContext['foods'] | null): void {
  if (!latest) return;
  [foods, upToDate] = [latest, true];
  if (!loading) void rebuild(); // sinon, la dernière lettre s'en charge
}

/** Les placards de départ (F5), dès que la table est lue ; et après un import, car une vieille sauvegarde n'en a pas (D7). */
export async function startCupboards(): Promise<void> {
  if (tables && (await fillCupboards(currentDb(), tables.ingredients))) refresh();
}

let loading = false;
let started = false;

/**
 * Derrière, sans bloquer ni annoncer, une fois le pack arrivé (R8, P11) : télécharge ce qui manque, et ne calcule rien. La mémoire et le calcul
 * attendent qu'un écran en ait besoin (D16) : l'appli s'ouvre sans à-coup. Appelée une fois par App.tsx.
 */
export function startLibrary(): void {
  whenPackReady(() => {
    void fetchAhead();
    window.addEventListener('online', () => void fetchAhead());
  });
}

async function fetchAhead(): Promise<void> {
  try {
    for (const letter of LETTERS) {
      if (reading) return await loadLibrary(); // un écran la lit déjà : il montre où elle en est
      if (!(await hasLetter(letter))) await fetchLetter(letter);
    }
  } catch {
    // Coupée : la suite viendra au retour du réseau, ou quand l'onglet s'ouvrira.
  }
}

/** Télécharge ce qui manque, une lettre à la fois ; coupée, reprend à la lettre manquante au retour du réseau (R8). */
export async function loadLibrary(): Promise<void> {
  await readLibrary();
  if (!started) {
    started = true;
    window.addEventListener('online', () => void loadLibrary());
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void loadLibrary());
  }
  const wanted = LETTERS.filter((letter) => !letters.has(letter) || stale.includes(letter));
  if (loading || !tables || !wanted.length || navigator.onLine === false) return;
  loading = true;
  const missing = letters.size < LETTERS.length;
  if (missing) useStore.setState({ state: 'loading' });
  try {
    for (const letter of wanted) {
      letters.set(letter, await fetchLetter(letter));
      stale = stale.filter((one) => one !== letter);
      useStore.setState({ letters: letters.size });
    }
  } catch {
    // Coupée : les lettres déjà là servent, la suite viendra. Une relecture du mois ratée ne se dit pas.
  } finally {
    loading = false;
    await rebuild();
  }
}

// ------------------------------------------------------------------- Calculer

type Built = Omit<ShelfDish, keyof Classified>;
let built: readonly Built[] = [];
let shelf: readonly ShelfDish[] = [];
let mine: Mine = { recipes: [], stars: [], strict: false, choices: {} };

interface Mine {
  recipes: MyRecipe[];
  stars: string[];
  strict: boolean;
  choices: FodmapChoices;
}

export const FODMAP_STRICT = 'fodmap.strict';
export const FODMAP_CHOICES = 'fodmap.choices';

async function readMine(db: Db): Promise<Mine> {
  const [recipes, stars, strict, choices] = await Promise.all([
    myRecipes(db),
    starred(db),
    readState<boolean>(db, FODMAP_STRICT),
    readState<FodmapChoices>(db, FODMAP_CHOICES),
  ]);
  return { recipes, stars, strict: strict ?? false, choices: choices ?? {} };
}

/** Relu après chaque écriture : ne recalcule que si ça a changé. */
function setMine(next: Mine): void {
  const changed = (key: keyof Mine) => JSON.stringify(next[key]) !== JSON.stringify(mine[key]);
  const [recipes, choices, marks] = [changed('recipes'), changed('choices'), changed('stars') || changed('strict')];
  mine = next;
  if (choices) void reclassify();
  else if (recipes) assemble();
  // Une étoile ou « Low FODMAP strict » ne change aucune recette : pas d'index à refaire, un dixième de seconde.
  else if (marks) useStore.setState({ stars: starsNow(), strict: mine.strict });
}

/** Les étoilées, les miennes comprises. */
const starsNow = () => new Set([...mine.recipes.filter(({ is_favorite }) => is_favorite).map(({ id }) => `recipe:${id}`), ...mine.stars]);

/**
 * Par petits pas, pour que l'écran réponde : d'un bloc, sur un vieil iPhone, il resterait figé une demi-seconde. `still` : ce calcul
 * est-il toujours le dernier demandé ?
 */
async function bySteps<T, R>(all: readonly T[], job: (one: T) => R, still = () => true): Promise<R[]> {
  const done: R[] = [];
  let since = performance.now();
  for (const one of all) {
    if (performance.now() - since > 25) {
      await new Promise((resolve) => setTimeout(resolve));
      if (!still()) break;
      since = performance.now();
    }
    done.push(job(one));
  }
  return done;
}

let round = 0;

/** Les recettes de la bibliothèque, pour une part (R10). */
async function rebuild(): Promise<void> {
  const [its, from] = [tables, ++round];
  const last = () => from === round;
  if (its) {
    const known = new Map([...letters.values()].flat().map((meal) => [meal.id, meal]));
    const next = await bySteps([...known.values()], (meal) => ({ mealId: meal.id, recipe: buildRecipe(meal, its, foods).recipe }), last);
    if (!last()) return; // un calcul plus récent le refait
    meals = known;
    built = next.flatMap(({ mealId, recipe }) => (recipe ? [{ ...recipe, photo_file: null, mealId }] : []));
  }
  await reclassify();
}

const context = (tables: RecipeTables): ClassifyContext => ({ tables, foods, month: Number(useNav.getState().today.slice(5, 7)), choices: mine.choices });

let turn = 0;

/** Leurs catégories, leur contrôle low FODMAP, leur version adaptée (R15 à R18). */
async function reclassify(): Promise<void> {
  const its = ++turn;
  const last = () => its === turn;
  const about = tables && context(tables);
  const next = about ? await bySteps(built, (dish) => ({ ...dish, ...classifyReady(dish.ref, dish, about) }), last) : [];
  if (!last()) return; // un calcul plus récent le refait
  shelf = next;
  assemble();
}

/** Un autre mois : ce qui est de saison change aussi (R18). L'appli reste parfois ouverte d'un jour à l'autre (D5). */
useNav.subscribe((now, before) => {
  if (now.today.slice(0, 7) !== before.today.slice(0, 7)) void reclassify();
});

const NO_TABLES: RecipeTables = { ingredients: [], recipes: [], seasons: {}, fodmap: [], swaps: [] };

function assemble(): void {
  const own = mine.recipes.map((recipe): ShelfDish => {
    const { id, yield_portions, photo_file, source, source_ref } = recipe;
    const dish = dishOf(recipe, tables);
    const ref = `recipe:${id}`;
    const original = source === 'mealdb' && source_ref ? meals.get(source_ref) : undefined;
    return {
      ...{ ...dish, ref, portions: yield_portions, photo_file, photo: original?.photo ?? null, mealId: original?.id ?? null },
      source: source === 'link' ? source_ref : (original?.source ?? null),
      ...classify(ref, dish, context(tables ?? NO_TABLES)),
    };
  });
  const replaced = new Set(own.flatMap(({ mealId }) => (mealId ? [`mealdb:${mealId}`] : [])));
  const dishes = [...own, ...shelf.filter(({ ref }) => !replaced.has(ref))];
  useStore.setState({
    ...{ dishes, byRef: new Map([...shelf, ...dishes].map((dish) => [dish.ref, dish])), ...indexOf(dishes) },
    ...{ stars: starsNow(), strict: mine.strict, choices: mine.choices, tables, letters: letters.size },
    // Dit en dernier, avec les recettes : « rien trouvé » ne se montre pas pendant le calcul.
    ...(!loading && { state: letters.size === LETTERS.length ? 'ready' : 'waiting' }),
  });
}
