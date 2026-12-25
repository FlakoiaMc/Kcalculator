import { create } from 'zustand';
import type { AiFridge, AiLine } from '../core/ai.ts';
import type { Ingredient } from '../core/dish.ts';
import { clampBox } from '../core/frames.ts';
import { covers, nameKey } from '../core/match.ts';
import { prepare, search, stateOf, type Prepared } from '../core/search.ts';
import { foodOf } from '../core/stock.ts';
import type { FoodItem } from '../core/types.ts';
import { knownChoice } from '../db/analysis.ts';
import type { Db } from '../db/db.ts';
import { recentFoodIds } from '../db/foods.ts';
import {
  capital, nextPhoto, saveSeen, scanView, SEEN_STATE, setPhoto, type FridgePhoto, type ScanView, type Seen, type StockItem,
} from '../db/stock.ts';
import { ingredientOf } from '../recipes/library.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import { shortName } from '../ui/add/results.ts';
import { showError } from '../ui/errors.ts';
import { foodsNote, foodsNow } from '../ui/foods.ts';
import { libraryNow, readLibrary } from '../ui/library.ts';
import { currentDb, watch, write } from '../ui/live.ts';
import { AnswerError, readFridge } from './answers.ts';
import { AiError, aiMessage, ask } from './client.ts';
import { loadPhoto } from './photos.ts';

/** Le frigo photographié (I20, F8) : une file à part, une photo à la fois. Claude dit ce qu'il y a et où ; l'appli, ce que ça vaut (F2). */

// ------------------------------------------------------------------ De la base et de la table

type Foods = readonly Prepared<FoodItem>[];

/** La table des ingrédients, une fois lue : rangé avant elle, « Oeuf » n'aurait pas la clé des recettes. null : jamais encore téléchargée. */
export const tablesReady = async (): Promise<RecipeTables | null> => {
  await readLibrary();
  return libraryNow().tables;
};

/** Ce que l'appli retient d'un aliment nommé : sa clé dans `stock`, son nom, sa fiche. */
export type Stocked = Pick<StockItem, 'key' | 'name' | 'food_id'>;

const labelled = (label: string) => ({ label, group: null, subgroup: null });

interface Names {
  exact: ReadonlyMap<string, Ingredient>;
  index: readonly Prepared<ReturnType<typeof labelled> & { ingredient: Ingredient }>[];
}
/** Les noms de la table, prêts à chercher : une fois par jeu de tables. */
const names = new WeakMap<RecipeTables, Names>();

function namesOf(tables: RecipeTables): Names {
  let its = names.get(tables);
  if (!its) {
    const rows = tables.ingredients.toReversed(); // le premier d'un même nom l'emporte
    its = {
      exact: new Map(rows.map((ingredient) => [nameKey(ingredient.name), ingredient])),
      index: tables.ingredients.map((ingredient) => prepare({ ...labelled(ingredient.name), ingredient })),
    };
    names.set(tables, its);
  }
  return its;
}

/** Son nom mot pour mot, comme le dit une carte : « Blanc de poulet ». Puis sa base ; puis un nom qu'il dit en entier : « bœuf haché ». */
function named(tables: RecipeTables, text: string): Ingredient | null {
  const { exact, index } = namesOf(tables);
  const key = nameKey(text);
  const based = ingredientOf(tables, { code: null, name: text });
  if (exact.has(key)) return exact.get(key)!;
  if (based && nameKey(based.base) === key) return based;
  const [hit] = search(text, index, 1);
  return hit && covers(text, hit.item) ? hit.item.ingredient : based;
}

/** Ce mot dit-il l'ingrédient ? Une « entrecôte » est du bœuf pour une recette, pas pour ses calories (F2). */
const says = (text: string, { name, base }: Ingredient): boolean =>
  nameKey(text) === nameKey(name) || ` ${nameKey(text)}`.includes(` ${nameKey(base)}`);

/**
 * Sa `base`, sinon son nom (R23), et sa fiche crue (F2) : « Riz, cuit » et « riz basmati » mènent à la même. Une fiche crue que la table ne
 * connaît pas reste elle-même. `texts` : ce qui le nomme, du plus précis au plus large. `tables` : null si elles ne sont pas encore là.
 */
export async function stocked(
  db: Db, tables: RecipeTables | null, name: string, foodId: number | null, texts: readonly string[] = [name],
): Promise<Stocked> {
  const food = await db.get<{ name: string; code: string | null }>("SELECT name, IIF(source = 'ciqual', source_code, NULL) AS code FROM food WHERE id = ?", [foodId]);
  const byCode = tables && food?.code ? ingredientOf(tables, { code: food.code, name: food.name }) : null;
  // La table donne parfois à un ingrédient la fiche la plus proche : son code ne le nomme que si ses mots le confirment, ou faute de mieux.
  const sure = byCode && [food!.name, ...texts].some((text) => covers(byCode.base, labelled(text))) ? byCode : null;
  const [first, ...broader] = tables ? texts.map((text) => named(tables, text)) : [];
  const ingredient = first ?? sure ?? broader.find(Boolean) ?? byCode;
  const its = (one: Ingredient) =>
    food ? food.code === one.raw || food.code === one.served || stateOf(food.name) === 'cuit' : texts.some((text) => says(text, one));
  const asRaw = ingredient && its(ingredient);
  const raw = asRaw ? await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [ingredient.raw]) : undefined;
  return {
    key: ingredient?.base ?? nameKey(name),
    // « Epinard », dit Ciqual : la table, elle, a ses accents.
    name: capital(ingredient && nameKey(ingredient.base) === nameKey(name) ? ingredient.base : name.trim()),
    food_id: raw?.id ?? foodId,
  };
}

/** Un aliment choisi dans la recherche, ou corrigé un jour (I10) : son nom court, comme dans les résultats. */
export async function stockedFood(db: Db, tables: RecipeTables | null, foodId: number): Promise<Stocked> {
  const { name } = (await db.get<{ name: string }>('SELECT name FROM food WHERE id = ?', [foodId]))!;
  return stocked(db, tables, shortName(name, stateOf(name))[0], foodId, [name]);
}

/** Chaque aliment vu : un choix corrigé passe devant (I10), puis la correspondance sûre (I6) ; sinon sa fiche est celle de la table, ou aucune. */
export async function matchSeen(
  db: Db,
  aliments: AiFridge['aliments'],
  { width, height }: Pick<FridgePhoto, 'width' | 'height'>,
  foods: Foods,
  tables: RecipeTables | null,
): Promise<Omit<Seen, 'photo'>[]> {
  const used = new Set(await recentFoodIds(db, -1));
  const found: Omit<Seen, 'photo'>[] = [];
  for (const one of aliments) {
    if (!nameKey(one.nom)) continue;
    await new Promise((resolve) => setTimeout(resolve)); // trente aliments d'affilée figeraient l'écran
    const line: AiLine = { ...one, ligne: 0, etat: SEEN_STATE, quantite: 0, unite: 'g', grammes: 0, origine: 'vue' };
    const known = await knownChoice(db, line);
    const its =
      known === null
        ? await stocked(db, tables, one.nom, foodOf(one, foods, used)?.id ?? null, [one.nom, ...one.termes])
        : await stockedFood(db, tables, known);
    found.push({
      ...its,
      box: clampBox(one.boite, width, height),
      ...{ said: one.nom, brand: one.marque, others: one.alternatives },
    });
  }
  return found;
}

// ------------------------------------------------------------------ La file

/** Ce que la file prend au dehors, remplacé dans ses essais. */
export interface Tools {
  ask: typeof ask;
  loadPhoto: typeof loadPhoto;
  foods: () => Promise<Foods>;
  tables: () => Promise<RecipeTables | null>;
}

const TOOLS: Tools = {
  ask,
  loadPhoto,
  /** L'index de recherche, Ciqual comprise : sans elle, rien n'aurait de calories. */
  foods: async () => {
    for (;;) {
      const foods = foodsNow();
      if (foods && !foodsNote()) return foods;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  },
  tables: tablesReady,
};

const NOTHING = 'Rien reconnu sur cette photo.';
/** Un réseau qui se dit présent ne prévient pas quand il revient. */
const OFFLINE_RETRY = 30_000;

let working: Promise<boolean> | undefined;
let woken = false;
/** L'appel en route, à couper si un autre scan prend la place de celui-ci. */
let current: AbortController | undefined;

/** Lit ce qui attend, une photo à la fois. Rend vrai si le réseau l'a arrêtée. */
export function workFridge(tools: Tools = TOOLS): Promise<boolean> {
  if (working) {
    woken = true;
    return Promise.resolve(false);
  }
  return (working = passes(tools).finally(() => (working = undefined)));
}

async function passes(tools: Tools): Promise<boolean> {
  let offline: boolean;
  do {
    woken = false;
    offline = false;
    for (let photo; !offline && (photo = await nextPhoto(currentDb())); ) offline = !(await readPhoto(photo, tools));
  } while (woken);
  return offline;
}

/** Une photo, de l'appel à la liste. Rend faux sans réseau : la suite attendra aussi. */
async function readPhoto({ file, width, height, answer }: FridgePhoto, tools: Tools): Promise<boolean> {
  const set = (next: Parameters<typeof setPhoto>[2]) => write((db) => setPhoto(db, file, next));
  const stop = (current = new AbortController());
  try {
    if (!(await set({ state: 'running', answer }))) return true;
    const [foods, tables] = await Promise.all([tools.foods(), tools.tables()]);
    if (!tables) throw new AiError('offline'); // jamais encore chargées : elles viennent avec le réseau
    if (answer === undefined) {
      const image = await tools.loadPhoto(file);
      if (!image) {
        await set({ state: 'failed', message: "La photo n'est plus sur cet iPhone." });
        return true;
      }
      answer = (await tools.ask('fridge', { photos: [image] }, stop.signal)).json;
      // Payée : rangée avant tout le reste (F8).
      if (!(await set({ state: 'running', answer }))) return true;
    }
    const { statut, message, aliments } = readFridge(answer);
    const seen = statut === 'ok' ? await matchSeen(currentDb(), aliments, { width, height }, foods, tables) : [];
    if (seen.length) await write((db) => saveSeen(db, file, seen));
    else await set({ state: 'failed', message: message || NOTHING });
    return true;
  } catch (error) {
    if (error instanceof AiError && error.reason === 'offline') {
      await set({ state: 'waiting', message: aiMessage(error), answer }); // un réseau sans débit se dit présent : c'est ce qui le trahit
      return false;
    }
    // Une réponse hors du schéma ne vaut rien ; une autre, payée, resservira.
    await set({ state: 'failed', message: aiMessage(error), again: true, ...(!(error instanceof AnswerError) && { answer }) });
    if (!(error instanceof AiError) && !(error instanceof AnswerError)) showError(error); // l'imprévu
    return true;
  } finally {
    current = undefined;
  }
}

// ------------------------------------------------------------------ Réveils

/** Le dernier scan, relu après chaque écriture : le frigo sait dès son ouverture s'il doit lancer l'appareil photo. undefined : pas encore lu. */
export const useScan = create<{ scan?: ScanView | null }>()(() => ({}));

let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Une photo vient d'être prise, ou le réseau est revenu. `restart` : c'est un nouveau scan, l'appel de l'ancien se coupe. */
export async function wakeFridge(restart = false): Promise<void> {
  clearTimeout(timer);
  if (restart) current?.abort();
  try {
    if (await workFridge()) timer = setTimeout(() => void wakeFridge(), OFFLINE_RETRY);
  } catch (error) {
    showError(error);
  }
}

/** Reprend une photo laissée en route, au lancement, au retour du réseau et au premier plan (F8). Appelée une fois par App.tsx. */
export function startFridge(): void {
  if (started) return; // en développement, React lance l'appli deux fois
  started = true;
  watch(scanView, (scan) => useScan.setState({ scan }));
  window.addEventListener('online', () => void wakeFridge());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void wakeFridge());
  void wakeFridge();
}
