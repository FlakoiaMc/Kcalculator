import { create } from 'zustand';
import { timeIn } from '../../core/meal.ts';
import { timeOf } from '../../core/day.ts';
import type { FoodInput, Section } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { rememberChoice } from '../../db/analysis.ts';
import { createFood, quantitiesToAdd } from '../../db/foods.ts';
import { changeFood, createEntry, setEntry } from '../../db/journal.ts';
import { productByCode } from '../../db/pack.ts';
import { addPackaged } from '../../db/parts.ts';
import { fillPending, foodByBarcode, saveProduct } from '../../db/products.ts';
import { noteMeal } from '../../db/recent.ts';
import { addRecipeFood, changeRecipeFood, createRecipe, logRecipe } from '../../db/recipes.ts';
import { OffError, type OnlineHit } from '../../off/client.ts';
import { lookup, type Lookup } from '../../off/lookup.ts';
import { splitSoon } from '../../off/parts.ts';
import { noteDish } from '../dish/log.ts';
import { showError } from '../errors.ts';
import { writeFoods } from '../foods.ts';
import { DOUBLE_TAP, ignoreDoubleTap } from '../kit/press.ts';
import type { ShelfDish } from '../library.ts';
import { write } from '../live.ts';
import { addLayer, back, closeSheet, moment, openSheet, push, useNav, type Layer, type Sheet } from '../nav.ts';
import { openPack } from '../pack.ts';
import { toast } from '../toast.ts';

/** Ce que font la feuille d'ajout et la fiche qui la couvre. */
type AddSheet = Extract<Sheet, { name: 'add' }>;

/** Un résultat : un aliment déjà là, ou un produit du pack, à recopier (P11). */
type Result = number | { code: string };
/** Un résultat, ou une fiche à créer avec lui. */
type Picked = Result | FoodInput;

const isAdd = (layer: Layer | undefined): layer is Layer & { sheet: AddSheet } =>
  layer?.kind === 'sheet' && layer.sheet.name === 'add';

/** Le champ de recherche reprend le clavier, vidé ou non : la feuille s'y abonne. */
export const useField = create<{ cleared: number; focused: number }>()(() => ({ cleared: 0, focused: 0 }));
const clearSearch = () => useField.setState(({ cleared }) => ({ cleared: cleared + 1 }));
const focusSearch = () => useField.setState(({ focused }) => ({ focused: focused + 1 }));

let lockedUntil = 0;

/** La liste change sous le doigt : un second toucher aussitôt n'ajoute rien, ni n'ouvre la tuile venue à sa place. Taper une lettre la rouvre. */
function lock(): boolean {
  if (performance.now() < lockedUntil) return false;
  lockedUntil = performance.now() + DOUBLE_TAP;
  ignoreDoubleTap();
  return true;
}
export const unlock = () => {
  lockedUntil = 0;
};

const idOf = (tx: Db, food: Picked) =>
  typeof food === 'number' ? food : 'code' in food ? copyProduct(tx, food.code) : createFood(tx, food);

/** La fiche d'un produit du pack, dans la même écriture que sa ligne. Les lignes qui attendaient ce code se remplissent (P8). */
async function copyProduct(tx: Db, code: string): Promise<number> {
  const known = await foodByBarcode(tx, code); // ajouté juste avant : sa fiche, peut-être corrigée, reste
  if (known !== null) return known;
  const pack = await openPack();
  const product = pack && (await productByCode(pack, code));
  if (!product) throw new Error('Ce produit n’est plus dans le fichier hors ligne.');
  const foodId = await saveProduct(tx, product);
  await fillPending(tx, foodId);
  return foodId;
}

const save = <T,>(food: Picked, job: (tx: Db) => Promise<T>) => (typeof food === 'number' ? write(job) : writeFoods(job));

/** L'entrée née dans une feuille, tant que celle-ci ne l'a pas retenue elle-même. */
let born: { layer: number; entryId: number } | undefined;
let last: Promise<unknown> = Promise.resolve();

/**
 * Le seul chemin vers le journal. L'entrée naît avec sa première ligne, dans la même écriture (J5), au jour affiché et dans
 * la section choisie (J6, J31). Un ajout attend le précédent : le deuxième doit connaître l'entrée du premier.
 */
function join<T extends { entryId: number }>(job: (known: number | undefined, when: { day: string; time: string }) => Promise<T>): Promise<T> {
  const layer = addLayer()?.id;
  const when = moment();
  return next(async () => {
    const sheet = addLayer();
    const known = (sheet?.id === layer && sheet?.sheet.entryId) || (born && born.layer === layer ? born.entryId : undefined);
    const added = await job(known, when);
    if (layer !== undefined) born = { layer, entryId: added.entryId };
    retain();
    return added;
  });
}

function next<T>(run: () => Promise<T>): Promise<T> {
  const job = last.then(run);
  last = job.catch(() => {});
  return job;
}

/**
 * Un aliment et la quantité de son + : dans la recette d'où vient la feuille, sinon dans l'entrée. Un plat préparé y entre avec ses aliments, ou
 * tel quel tant que sa liste n'est pas lue (P13). Rend sa ligne, à ouvrir ; aucune s'il en a fait plusieurs.
 */
async function add(food: Picked): Promise<{ entryId?: number; lineId?: number }> {
  const recipeId = addLayer()?.sheet.recipeId;
  const picked = async (tx: Db) => {
    const foodId = await idOf(tx, food);
    return [foodId, (await quantitiesToAdd(tx, [foodId])).get(foodId)!] as const;
  };
  if (recipeId !== undefined)
    return next(() => save(food, async (tx) => ({ lineId: await addRecipeFood(tx, recipeId, ...(await picked(tx))) })));
  const { entryId, lineIds, split } = await join((known, when) =>
    save(food, async (tx) => {
      const [foodId, quantity] = await picked(tx);
      const entryId = known ?? (await createEntry(tx, when));
      return { entryId, ...(await addPackaged(tx, entryId, foodId, quantity)) };
    }),
  );
  if (split) return { entryId };
  const lineId = lineIds[0]!;
  void splitSoon(lineId); // une fois l'écriture finie ; une ligne qui n'est pas un plat préparé n'attend rien
  return { entryId, lineId };
}

/** Ce qui se note d'un coup, avec ses aliments : seul, il nomme l'entrée ; dans une entrée en cours, il y verse ses lignes (R4). */
type To = { entryId?: number; day: string; time: string };
const pour = (note: (to: To) => Promise<number>, entryId?: number) =>
  join(async (known = entryId, when) => ({ entryId: await note({ ...when, ...(known !== undefined && { entryId: known }) }) }));

const pourDish = (dish: ShelfDish, adapted: boolean) =>
  pour(({ entryId, ...at }) => noteDish(dish, { adapted, at, ...(entryId !== undefined && { entryId }) }));
const pourMeal = (source: number) => pour((to) => write((tx) => noteMeal(tx, source, to)));

/** La feuille retient l'entrée née, si elle est toujours au-dessus : fermée ou couverte, openSheet en ouvrirait une autre. */
function retain() {
  const top = useNav.getState().layers.at(-1);
  if (!born || !isAdd(top) || top.id !== born.layer) return;
  if (!top.sheet.entryId) openSheet({ ...top.sheet, entryId: born.entryId });
  born = undefined;
}

/** Matin, Midi, Soir, en tête de la feuille : la suite y naîtra, et ce qui est déjà ajouté s'y range, à son heure (J31). */
export async function chooseSection(section: Section): Promise<void> {
  const sheet = addLayer()?.sheet;
  if (!sheet || sheet.section === section) return;
  openSheet({ ...sheet, section });
  const entryId = sheet.entryId ?? (await bornEntry());
  if (entryId) await write((tx) => setEntry(tx, entryId, { time: timeIn(section, timeOf(new Date())) }));
}

/** L'entrée que la feuille vient de faire naître sans la retenir encore : le scanner qui la couvre la rejoint aussi (J5). */
export async function bornEntry(): Promise<number | undefined> {
  await last;
  const top = addLayer();
  return born && born.layer === top?.id ? born.entryId : top?.sheet.entryId; // la feuille a pu la retenir pendant l'attente
}

/** Le + d'un résultat. */
export async function addAndStay(food: Result): Promise<void> {
  if (!lock()) return;
  clearSearch();
  await add(food);
}

/** Le + d'une recette, la mienne ou de la bibliothèque : une part, aliment par aliment (A17, R4). */
export async function addDishAndStay(dish: ShelfDish, adapted: boolean): Promise<void> {
  if (!lock()) return;
  clearSearch();
  await pourDish(dish, adapted);
}

/** « Ajouter » de sa fiche, ouverte depuis la feuille : comme son +, puis la feuille revient et attend la suite. */
export async function addDishAndReturn(dish: ShelfDish, adapted: boolean): Promise<void> {
  await pourDish(dish, adapted);
  ignoreDoubleTap(); // une rangée de la feuille vient sous le doigt
  if (useNav.getState().layers.at(-1)?.kind === 'screen') back();
  clearSearch();
  retain();
}

/** Le + d'un plat de « Récents » : le même repas, noté à nouveau (A10). */
export async function addMealAndStay(entryId: number): Promise<void> {
  if (!lock()) return;
  clearSearch();
  await pourMeal(entryId);
}

/** Le toucher l'ajoute aussi, et ouvre l'entrée, comme un aliment (A11). */
export async function pickMeal(source: number): Promise<void> {
  if (!lock()) return;
  const { entryId } = await pourMeal(source);
  closeSheet();
  push({ name: 'entry', entryId });
}

/** « Ajouter » de la feuille Portion : c'est noté, la feuille d'ajout qu'elle couvre se ferme aussi (partie 6 : trois gestes). */
export async function addPortions(recipeId: number, portions: number, entryId?: number): Promise<void> {
  if (!lock()) return;
  const covers = isAdd(useNav.getState().layers.at(-2));
  // La feuille d'ajout sait mieux : passé minuit, elle a oublié l'entrée d'hier (D5).
  await pour((to) => write((tx) => logRecipe(tx, recipeId, { ...to, portions })), covers ? undefined : entryId);
  closeSheet();
  if (covers) closeSheet();
}

/** « Créer la recette “chili” » : l'ouvre, vide. */
export async function newRecipe(name: string): Promise<void> {
  if (!lock()) return;
  push({ name: 'recipe', recipeId: await write((tx) => createRecipe(tx, { name })) });
}

/** Toucher un résultat : l'ajoute, ou le met à la place de la ligne à changer (J13), et ouvre cette ligne. */
export async function pick(food: Result): Promise<void> {
  if (lock()) await place(food);
}

const UNREAD: Record<Exclude<Lookup['found'], 'food'>, string> = {
  offline: 'Fiche pas encore lue : pas de réseau, ou Open Food Facts ne répond pas.',
  unknown: "Produit inconnu d'Open Food Facts.",
  store: 'Ce code est propre au magasin.',
};

/** Ce que dit un appel refusé ou perdu (P9). */
export function offText({ reason, retryIn }: OffError): string {
  if (reason === 'busy') return `Trop de recherches d'un coup. Réessaie dans ${retryIn ?? 60}\u00a0s.`;
  return reason === 'offline' ? 'Pas de réseau.' : 'Open Food Facts ne répond pas.';
}

/** La fiche, ou la phrase qui dit pourquoi elle manque. */
async function readOnline(code: string): Promise<number | string> {
  try {
    const read = await lookup(code);
    return read.found === 'food' ? read.foodId : UNREAD[read.found];
  } catch (error) {
    if (error instanceof OffError) return offText(error);
    throw error;
  }
}

/**
 * Un produit en ligne : sa fiche se lit par son code, puis il s'ajoute comme un autre (P9). `open` : ouvre ensuite sa
 * ligne. `shown` : ses résultats sont encore à l'écran. Rend la phrase à montrer si la lecture n'a rien donné.
 */
export async function addOnline({ code, name }: OnlineHit, open: boolean, shown: () => boolean): Promise<string | undefined> {
  if (!lock()) return;
  if (!open) focusSearch(); // dans le geste : après la lecture, iOS n'ouvrirait plus le clavier
  const asked = addLayer();
  try {
    const food = await readOnline(code);
    const sheet = addLayer();
    const same = sheet !== undefined && sheet.id === asked?.id;
    const here = same && shown() && useNav.getState().layers.at(-1) === sheet;
    if (typeof food === 'string') {
      if (!here) toast(`Pas ajouté : ${name}.`);
      return food;
    }
    lockedUntil = performance.now() + DOUBLE_TAP;
    if (here && open) await place(food);
    else if (here) {
      clearSearch();
      await add(food);
    } else if (same && !sheet.sheet.replaceLineId) await add(food); // l'aliment suivant se tape déjà
    else toast(`Pas ajouté : ${name}.`);
  } catch (error) {
    showError(error);
  }
}

async function place(food: Picked): Promise<void> {
  const { entryId, replaceLineId, recipeId } = addLayer()?.sheet ?? {};
  if (recipeId !== undefined) {
    if (replaceLineId) await save(food, async (tx) => changeRecipeFood(tx, replaceLineId, await idOf(tx, food)));
    const lineId = replaceLineId ?? (await add(food)).lineId!;
    closeSheet();
    return push({ name: 'recipe', recipeId, lineId });
  }
  const line = entryId && replaceLineId ? { entryId, lineId: replaceLineId } : undefined;
  if (line)
    await save(food, async (tx) => {
      const foodId = await idOf(tx, food);
      await rememberChoice(tx, line.lineId, foodId); // d'abord : la ligne porte encore l'aliment de l'IA (I10)
      await changeFood(tx, line.lineId, foodId);
    });
  const { entryId: opened, lineId } = line ?? (await add(food));
  closeSheet();
  push({ name: 'entry', entryId: opened!, ...(lineId !== undefined && { lineId }) });
}

/** « Enregistrer » d'une fiche neuve : elle rejoint l'entrée, et la feuille attend l'aliment suivant. */
export async function createAndAdd(input: FoodInput): Promise<void> {
  if (addLayer()?.sheet.replaceLineId) return place(input);
  await add(input);
  if (useNav.getState().layers.at(-1)?.kind === 'screen') back();
  clearSearch();
  retain();
}
