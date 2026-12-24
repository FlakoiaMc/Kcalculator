import { create } from 'zustand';
import { timeOf } from '../../core/day.ts';
import type { FoodInput } from '../../core/types.ts';
import type { Db } from '../../db/db.ts';
import { createFood, quantitiesToAdd } from '../../db/foods.ts';
import { addFood as addLine, changeFood, createEntry } from '../../db/journal.ts';
import { writeFoods } from '../foods.ts';
import { write } from '../live.ts';
import { back, closeSheet, openSheet, push, useNav, type Layer, type Sheet } from '../nav.ts';

/** Ce que font la feuille d'ajout et la fiche qui la couvre. */
type AddSheet = Extract<Sheet, { name: 'add' }>;

/** Un aliment déjà là, ou une fiche à créer avec lui. */
type Picked = number | FoodInput;

const isAdd = (layer: Layer | undefined): layer is Layer & { sheet: AddSheet } =>
  layer?.kind === 'sheet' && layer.sheet.name === 'add';
const addLayer = () => useNav.getState().layers.findLast(isAdd);

/** Vide le champ de recherche : la feuille s'y abonne. */
export const useCleared = create<{ times: number }>()(() => ({ times: 0 }));
const clearSearch = () => useCleared.setState(({ times }) => ({ times: times + 1 }));

const DOUBLE_TAP = 400;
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

const idOf = (db: Db, food: Picked) => (typeof food === 'number' ? food : createFood(db, food));
const save = <T,>(food: Picked, job: (tx: Db) => Promise<T>) => (typeof food === 'number' ? write(job) : writeFoods(job));

/** L'entrée née dans une feuille, tant que celle-ci ne l'a pas retenue elle-même. */
let born: { layer: number; entryId: number } | undefined;
let last: Promise<unknown> = Promise.resolve();

/**
 * Le seul chemin par lequel un aliment s'ajoute. L'entrée naît avec sa première ligne, dans la même écriture (J5), au jour
 * affiché et à l'heure du moment (J6). Un ajout attend le précédent : le deuxième doit connaître l'entrée du premier.
 */
function add(food: Picked): Promise<{ entryId: number; lineId: number }> {
  const layer = addLayer()?.id;
  const { day } = useNav.getState();
  const time = timeOf(new Date());
  const job = last.then(async () => {
    const sheet = addLayer();
    const known = (sheet?.id === layer && sheet?.sheet.entryId) || (born?.layer === layer ? born?.entryId : undefined);
    const added = await save(food, async (tx) => {
      const foodId = await idOf(tx, food);
      const entryId = known ?? (await createEntry(tx, { day, time }));
      const quantity = (await quantitiesToAdd(tx, [foodId])).get(foodId)!;
      return { entryId, lineId: await addLine(tx, entryId, foodId, quantity) };
    });
    if (layer !== undefined) born = { layer, entryId: added.entryId };
    retain();
    return added;
  });
  last = job.catch(() => {});
  return job;
}

/** La feuille retient l'entrée née, si elle est toujours au-dessus : fermée ou couverte, openSheet en ouvrirait une autre. */
function retain() {
  const top = useNav.getState().layers.at(-1);
  if (!born || !isAdd(top) || top.id !== born.layer) return;
  if (!top.sheet.entryId) openSheet({ name: 'add', entryId: born.entryId });
  born = undefined;
}

/** Le + d'un résultat. */
export async function addAndStay(foodId: number): Promise<void> {
  if (!lock()) return;
  clearSearch();
  await add(foodId);
}

/** Toucher un résultat : l'ajoute, ou le met à la place de la ligne à changer (J13), et ouvre cette ligne. */
export async function pick(foodId: number): Promise<void> {
  if (lock()) await place(foodId);
}

async function place(food: Picked): Promise<void> {
  const { entryId, replaceLineId } = addLayer()?.sheet ?? {};
  const line = entryId && replaceLineId ? { entryId, lineId: replaceLineId } : undefined;
  if (line) await save(food, async (tx) => changeFood(tx, line.lineId, await idOf(tx, food)));
  const { entryId: opened, lineId } = line ?? (await add(food));
  closeSheet();
  push({ name: 'entry', entryId: opened, lineId });
}

/** « Enregistrer » d'une fiche neuve : elle rejoint l'entrée, et la feuille attend l'aliment suivant. */
export async function createAndAdd(input: FoodInput): Promise<void> {
  if (addLayer()?.sheet.replaceLineId) return place(input);
  await add(input);
  if (useNav.getState().layers.at(-1)?.kind === 'screen') back();
  clearSearch();
  retain();
}
