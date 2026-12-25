import { create } from 'zustand';
import { timeOf } from '../../core/day.ts';
import type { FoodInput } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { rememberChoice } from '../../db/analysis.ts';
import { createFood, quantitiesToAdd } from '../../db/foods.ts';
import { addFood as addLine, changeFood, createEntry } from '../../db/journal.ts';
import { productByCode } from '../../db/pack.ts';
import { fillPending, foodByBarcode, saveProduct } from '../../db/products.ts';
import { addRecipeFood, changeRecipeFood, createRecipe, logRecipe } from '../../db/recipes.ts';
import { OffError, type OnlineHit } from '../../off/client.ts';
import { lookup, type Lookup } from '../../off/lookup.ts';
import { showError } from '../errors.ts';
import { writeFoods } from '../foods.ts';
import { DOUBLE_TAP } from '../kit/press.ts';
import { write } from '../live.ts';
import { back, closeSheet, openSheet, push, useNav, type Layer, type Sheet } from '../nav.ts';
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
const addLayer = () => useNav.getState().layers.findLast(isAdd);

/** Le champ de recherche reprend le clavier, vidé ou non : la feuille s'y abonne. */
export const useField = create<{ cleared: number; focused: number }>()(() => ({ cleared: 0, focused: 0 }));
const clearSearch = () => useField.setState(({ cleared }) => ({ cleared: cleared + 1 }));
const focusSearch = () => useField.setState(({ focused }) => ({ focused: focused + 1 }));

let lockedUntil = 0;

/** La liste vient de changer sous le doigt : un second toucher aussitôt n'ajoute rien. Taper une lettre la rouvre. */
function lock(): boolean {
  if (performance.now() < lockedUntil) return false;
  lockedUntil = performance.now() + DOUBLE_TAP;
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
 * Le seul chemin vers le journal. L'entrée naît avec sa première ligne, dans la même écriture (J5), au jour affiché et à
 * l'heure du moment (J6). Un ajout attend le précédent : le deuxième doit connaître l'entrée du premier.
 */
function join<T extends { entryId: number }>(job: (known: number | undefined, when: { day: string; time: string }) => Promise<T>): Promise<T> {
  const layer = addLayer()?.id;
  const when = { day: useNav.getState().day, time: timeOf(new Date()) };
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

/** Un aliment et la quantité de son + : dans la recette d'où vient la feuille, sinon dans l'entrée. */
function add(food: Picked): Promise<{ entryId?: number; lineId: number }> {
  const recipeId = addLayer()?.sheet.recipeId;
  const picked = async (tx: Db) => {
    const foodId = await idOf(tx, food);
    return [foodId, (await quantitiesToAdd(tx, [foodId])).get(foodId)!] as const;
  };
  if (recipeId !== undefined)
    return next(() => save(food, async (tx) => ({ lineId: await addRecipeFood(tx, recipeId, ...(await picked(tx))) })));
  return join((known, when) =>
    save(food, async (tx) => {
      const [foodId, quantity] = await picked(tx);
      const entryId = known ?? (await createEntry(tx, when));
      return { entryId, lineId: await addLine(tx, entryId, foodId, quantity) };
    }),
  );
}

/** Une recette : seule, elle nomme l'entrée ; dans une entrée en cours, elle verse ses lignes (R4). */
const addRecipe = (recipeId: number, portions: number, entryId?: number) =>
  join(async (known = entryId, when) => ({
    entryId: await write((tx) => logRecipe(tx, recipeId, { ...when, portions, ...(known !== undefined && { entryId: known }) })),
  }));

/** La feuille retient l'entrée née, si elle est toujours au-dessus : fermée ou couverte, openSheet en ouvrirait une autre. */
function retain() {
  const top = useNav.getState().layers.at(-1);
  if (!born || !isAdd(top) || top.id !== born.layer) return;
  if (!top.sheet.entryId) openSheet({ name: 'add', entryId: born.entryId });
  born = undefined;
}

/** L'entrée que la feuille vient de faire naître sans la retenir encore : le scanner qui la couvre la rejoint aussi (J5). */
export async function bornEntry(): Promise<number | undefined> {
  await last;
  return born && born.layer === addLayer()?.id ? born.entryId : undefined;
}

/** Le + d'un résultat. */
export async function addAndStay(food: Result): Promise<void> {
  if (!lock()) return;
  clearSearch();
  await add(food);
}

/** Le + d'une recette : une portion (R2). */
export async function addPortionAndStay(recipeId: number): Promise<void> {
  if (!lock()) return;
  clearSearch();
  await addRecipe(recipeId, 1);
}

/** « Ajouter » de la feuille Portion : c'est noté, la feuille d'ajout qu'elle couvre se ferme aussi (partie 6 : trois gestes). */
export async function addPortions(recipeId: number, portions: number, entryId?: number): Promise<void> {
  if (!lock()) return;
  const covers = isAdd(useNav.getState().layers.at(-2));
  // La feuille d'ajout sait mieux : passé minuit, elle a oublié l'entrée d'hier (D5).
  await addRecipe(recipeId, portions, covers ? undefined : entryId);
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
    const lineId = replaceLineId ?? (await add(food)).lineId;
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
  push({ name: 'entry', entryId: opened!, lineId });
}

/** « Enregistrer » d'une fiche neuve : elle rejoint l'entrée, et la feuille attend l'aliment suivant. */
export async function createAndAdd(input: FoodInput): Promise<void> {
  if (addLayer()?.sheet.replaceLineId) return place(input);
  await add(input);
  if (useNav.getState().layers.at(-1)?.kind === 'screen') back();
  clearSearch();
  retain();
}
