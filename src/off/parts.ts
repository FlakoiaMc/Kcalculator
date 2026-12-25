import { dayOf } from '../core/day.ts';
import { decompose, type PackIngredient } from '../core/decompose.ts';
import type { Db } from '../db/db.ts';
import { foodById } from '../db/foods.ts';
import { awaitParts, ciqualCards, listOf, saveParts, splitReady, WAITING } from '../db/parts.ts';
import { learnProduct } from '../db/products.ts';
import { referenceVersion } from '../db/reference.ts';
import { readState } from '../db/state.ts';
import { writeFoods } from '../ui/foods.ts';
import { currentDb, write } from '../ui/live.ts';
import { fetchProduct, OffError } from './client.ts';

/** De la liste d'ingrédients d'un emballage à ses aliments (P13). Lue en ligne une fois ; ensuite, food_part suffit. */

/** 'parts' : ses aliments sont connus. 'short' : sa liste n'y suffit pas. 'offline' : pas de réseau, ou Open Food Facts ne répond pas. */
export type Learned = 'parts' | 'short' | 'offline';

const codesOf = (list: readonly PackIngredient[]): string[] => list.flatMap(({ code, parts }) => [...(code === null ? [] : [code]), ...codesOf(parts)]);

/**
 * Range les aliments d'un produit dont la liste vient d'être lue, dans la même écriture que sa fiche ; ce qui n'est pas un plat préparé n'en a pas.
 * Sans Ciqual, à la toute première ouverture, rien ne se juge : la liste se relira.
 */
export async function keepParts(tx: Db, foodId: number, ingredients: readonly PackIngredient[]): Promise<void> {
  const { food } = (await foodById(tx, foodId))!;
  if (!food.is_dish) return saveParts(tx, foodId, []);
  if (!(await referenceVersion(tx))) return;
  const cards = await ciqualCards(tx, codesOf(ingredients));
  await saveParts(tx, foodId, decompose(ingredients, food, (code) => cards.get(code)) ?? []);
}

const reading = new Map<number, Promise<void>>();

/**
 * Relit un produit gardé (P3) : photo, famille, plat préparé, aliments. Ni ses valeurs ni un repas noté ne changent. Demandé deux fois à la fois,
 * il ne se lit qu'une. Lève OffError.
 */
export function relearn(foodId: number): Promise<void> {
  const job = reading.get(foodId) ?? read(foodId).finally(() => reading.delete(foodId));
  reading.set(foodId, job);
  return job;
}

async function read(foodId: number): Promise<void> {
  const { source, source_code: code } = (await foodById(currentDb(), foodId))?.food ?? {};
  if (source !== 'off' || !code) return;
  const product = await fetchProduct(code);
  await writeFoods(async (tx) => {
    if (!(await foodById(tx, foodId))) return; // effacé entre-temps par un import
    if (product) await learnProduct(tx, foodId, product);
    await keepParts(tx, foodId, product?.ingredients ?? []); // inconnu : il n'y a rien à lire, et rien à redemander
  });
}

/** Lit la liste d'ingrédients d'un produit et range ses parts, si ce n'est pas déjà fait. Ne change aucun repas. */
export async function learnParts(foodId: number): Promise<Learned> {
  const known = await listOf(currentDb(), foodId);
  if (known) return known;
  try {
    await relearn(foodId);
  } catch (error) {
    if (!(error instanceof OffError)) throw error;
  }
  return (await listOf(currentDb(), foodId)) ?? 'offline';
}

/**
 * Un plat préparé vient de s'ajouter tel quel, faute de liste (P13) : elle se lit derrière. Arrivée le jour même, si personne n'a touché la ligne,
 * ses aliments la remplacent, sans annonce. L'attente survit à une fermeture. Une autre ligne n'attend rien.
 */
export async function splitSoon(lineId: number): Promise<void> {
  if (!(await currentDb().tx((tx) => awaitParts(tx, lineId)))) return;
  try {
    await splitWaiting();
  } catch (error) {
    if (!(error instanceof OffError)) throw error; // sans réseau, la file reprendra à son retour (lookup.ts)
  }
}

/** Décompose les plats en attente, en lisant une à une les listes qui manquent. Lève OffError quand il faut s'arrêter là. */
export async function splitWaiting(): Promise<void> {
  if (!(await readState(currentDb(), WAITING))) return;
  const asked = new Set<number>();
  for (;;) {
    const unread = await write((tx) => splitReady(tx, dayOf(new Date())));
    const next = unread.find((foodId) => !asked.has(foodId));
    if (next === undefined) return;
    asked.add(next);
    try {
      await relearn(next);
    } catch (error) {
      if (!(error instanceof OffError) || error.reason !== 'server') throw error; // une panne ne vaut que pour ce produit
    }
  }
}
