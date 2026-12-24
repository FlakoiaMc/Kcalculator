import { create } from 'zustand';
import { prepare, type Prepared } from '../core/search.ts';
import type { FoodItem } from '../core/types.ts';
import type { Db } from '../db/db.ts';
import { foodItems } from '../db/foods.ts';
import { referenceVersion } from '../db/reference.ts';
import { updateReference } from '../db/updateReference.ts';
import type { WebDatabase } from '../db/web.ts';
import { showError } from './errors.ts';
import { currentDb, write } from './live.ts';

type Index = readonly Prepared<FoodItem>[];

/** L'index de recherche, en mémoire : la frappe ne touche pas la base (A9). */
const useIndex = create<{ foods?: Index; offline: boolean }>()(() => ({ offline: false }));

/** `undefined` tant que Ciqual n'est pas prête : montre alors useFoodsNote(). */
export const useFoods = () => useIndex((state) => state.foods);
export const foodsNow = () => useIndex.getState().foods;

export const useFoodsNote = () =>
  useIndex(({ offline }) =>
    offline ? "La base d'aliments se chargera dès que tu auras du réseau." : "La base d'aliments se prépare.",
  );

async function reload(db: Db) {
  const known = new Map(foodsNow()?.map((food) => [food.item.id, food]));
  const foods = (await foodItems(db)).map((item) => {
    const old = known.get(item.id);
    // Découper toute la table prend 50 ms, assez pour accrocher une transition : seuls les libellés changés y repassent.
    return old && sameText(old.item, item) ? { ...old, item } : prepare(item);
  });
  useIndex.setState({ foods, offline: false });
}

const sameText = (a: FoodItem, b: FoodItem) => a.label === b.label && a.group === b.group && a.subgroup === b.subgroup;

/** Au lancement : l'index tout de suite, puis la table Ciqual si l'appli en apporte une autre (A7). */
export async function startFoods(database: WebDatabase): Promise<void> {
  const { db } = database;
  try {
    if (await referenceVersion(db)) await reload(db);
    if (await updateReference(database)) await reload(db);
  } catch (error) {
    if (navigator.onLine) showError(error);
    else useIndex.setState({ offline: true });
    window.addEventListener('online', () => void startFoods(database), { once: true });
  }
}

/** Écrit un aliment, puis met l'index à jour : à la fin, la recherche le trouve. */
export async function writeFoods<T>(job: (tx: Db) => Promise<T>): Promise<T> {
  const result = await write(job);
  await reload(currentDb());
  return result;
}
