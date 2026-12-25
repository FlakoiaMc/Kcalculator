import { create } from 'zustand';
import { prepare, type Prepared } from '../core/search.ts';
import type { FoodItem } from '../core/types.ts';
import type { Db } from '../db/db.ts';
import { foodItems, type FoodCard } from '../db/foods.ts';
import { referenceVersion } from '../db/reference.ts';
import { DownloadError, updateReference } from '../db/updateReference.ts';
import type { WebDatabase } from '../db/web.ts';
import { showError } from './errors.ts';
import { currentDb, refresh, write } from './live.ts';

type Index = readonly Prepared<FoodCard>[];

interface Foods {
  foods?: Index;
  /** Ciqual est dans la base. Avant, l'index ne porte que les fiches de l'utilisateur. */
  ready: boolean;
  offline: boolean;
}

/** L'index de recherche, en mémoire : la frappe ne touche pas la base (A9). */
const useIndex = create<Foods>()(() => ({ ready: false, offline: false }));

/** `undefined` avant la première lecture de la base. */
export const useFoods = () => useIndex((state) => state.foods);
export const foodsNow = () => useIndex.getState().foods;

/** Ce qui manque à la recherche, vide quand tout est là. */
const noteOf = ({ ready, offline }: Foods) => {
  if (ready) return '';
  return offline ? "La base d'aliments se chargera dès que tu auras du réseau." : "La base d'aliments se prépare.";
};
export const useFoodsNote = () => useIndex(noteOf);
export const foodsNote = () => noteOf(useIndex.getState());

async function reload(db: Db) {
  const known = new Map(foodsNow()?.map((food) => [food.item.id, food]));
  const ready = !!(await referenceVersion(db));
  const foods = (await foodItems(db)).map((item) => {
    const old = known.get(item.id);
    // Découper toute la table prend 50 ms, assez pour accrocher une transition : seuls les libellés changés y repassent.
    return old && sameText(old.item, item) ? { ...old, item } : prepare(item);
  });
  useIndex.setState({ foods, ready });
}

const sameText = (a: FoodItem, b: FoodItem) => a.label === b.label && a.group === b.group && a.subgroup === b.subgroup;

/** Au lancement : l'index tout de suite, puis la table Ciqual si l'appli en apporte une autre (A7). */
export async function startFoods(database: WebDatabase): Promise<void> {
  const { db } = database;
  try {
    await reload(db);
    if (await updateReference(database)) {
      await reload(db);
      refresh(); // l'écran ouvert lisait la table d'avant : dans celle de la V1, aucun aliment n'a de famille (S18)
    }
  } catch (error) {
    if (!(error instanceof DownloadError)) return showError(error);
    useIndex.setState({ offline: true });
    await nextChance();
    return startFoods(database);
  }
}

const RETRY = 15_000;

/** Au retour du réseau ou de l'appli, sinon un peu plus tard : un réseau faible se dit présent et ne prévient pas quand il revient. */
function nextChance(): Promise<void> {
  return new Promise((resolve) => {
    const listening = new AbortController();
    const go = () => (listening.abort(), clearTimeout(timer), resolve());
    const timer = setTimeout(go, RETRY);
    window.addEventListener('online', go, listening);
    document.addEventListener('visibilitychange', go, listening);
  });
}

/** Écrit un aliment, puis met l'index à jour : à la fin, la recherche le trouve. */
export async function writeFoods<T>(job: (tx: Db) => Promise<T>): Promise<T> {
  const result = await write(job);
  await reload(currentDb());
  return result;
}
