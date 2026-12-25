/** Le frigo et les placards (F1 à F6, F8). */
import type { AiLine } from '../core/ai.ts';
import type { Ingredient } from '../core/dish.ts';
import type { Box } from '../core/frames.ts';
import { nameKey } from '../core/match.ts';
import { ALWAYS, type Stock } from '../core/stock.ts';
import type { Basis } from '../core/types.ts';
import type { Db } from './db.ts';
import { readState, writeState } from './state.ts';

export interface StockItem {
  place: 'fridge' | 'cupboard';
  /** La `base` de la table des ingrédients, sinon le nom normalisé. */
  key: string;
  name: string;
  food_id: number | null;
  /** Le jour où il a été vu. */
  seen_on: string | null;
}

/** Ce qu'en dit sa fiche, relue à chaque fois : ses calories ne viennent jamais de Claude (F2). Sans fiche, tout est null. */
export interface Known {
  kcal: number | null;
  basis: Basis | null;
  image_url: string | null;
}
export type StockView = StockItem & Known;

/** Une photo du frigo, rangée avec celles des repas (D12) ; ses dimensions sont celles qu'a vues Claude : les cadres s'y mesurent (I20). */
export interface FridgePhoto {
  file: string;
  width: number;
  height: number;
  /** 'waiting' : pas de réseau, ou laissée en route ; elle repart à son retour (F8). */
  state: 'waiting' | 'running' | 'done' | 'failed';
  /** Pourquoi rien n'a été reconnu, en une phrase. */
  message?: string;
  /** Claude n'a pas répondu : la même photo peut repartir. */
  again?: boolean;
  /** Sa réponse, payée, tant que les aliments n'en sont pas tirés : l'appli fermée entre les deux ne la redemande pas (F8). */
  answer?: unknown;
}

/** Un aliment reconnu sur une photo. */
export interface Seen {
  /** Sa clé dans `stock` : « tomate cerise » et « tomate » ont la même, et chacune son cadre. */
  key: string;
  name: string;
  food_id: number | null;
  /** Le rang de sa photo, à partir de 0, et son cadre ; null : l'aliment n'est que dans la liste (F3). */
  photo: number;
  box: Box | null;
  /** Ce que Claude en a dit : un choix corrigé s'y retient, et ses doutes se proposent d'abord (I10). */
  said: string;
  brand: string;
  others: string[];
}

/** Le dernier scan (F8) : il vit dans app_state, hors de la file des repas, jusqu'au suivant. */
export interface FridgeScan {
  /** Le jour où il a été fait. */
  day: string;
  /** Quatre au plus (F1). */
  photos: FridgePhoto[];
  /** Ce qui a été vu, du plus visible au moins visible, photo après photo. */
  seen: Seen[];
  /** Ce que le frigo contenait avant lui : sa première réponse l'efface, un scan raté le laisse. */
  before?: string[];
}
export const FRIDGE_SCAN = 'fridge.scan';
export const MOST_PHOTOS = 4;

// ------------------------------------------------------------------ Lire

const KNOWN = 'f.kcal, f.basis, f.image_url';

export const stockItems = (db: Db, place: StockItem['place']): Promise<StockView[]> =>
  db.all<StockView>(
    `SELECT s.*, ${KNOWN} FROM stock s LEFT JOIN food_current f ON f.id = s.food_id WHERE s.place = ? ORDER BY s.name COLLATE NOCASE`,
    [place],
  );

/** Ce qu'il y a, par `base` : ce que lit la faisabilité d'une recette (F6). Sel, poivre et eau, eux, ne manquent jamais. */
export async function stockNow(db: Db): Promise<Stock> {
  const items = await db.all<Pick<StockItem, 'place' | 'key'>>('SELECT place, key FROM stock');
  const at = (place: StockItem['place']) => new Set(items.filter((item) => item.place === place).map(({ key }) => key));
  return { fridge: at('fridge'), cupboard: at('cupboard') };
}

const scanOf = (db: Db) => readState<FridgeScan>(db, FRIDGE_SCAN);

/** Le dernier scan, chaque aliment avec les calories de sa fiche. null : aucun encore. */
export type ScanView = Omit<FridgeScan, 'seen'> & { seen: (Seen & Known)[] };
export async function scanView(db: Db): Promise<ScanView | null> {
  const scan = await scanOf(db);
  if (!scan) return null;
  const facts = await db.all<Known & { id: number }>(`SELECT f.id, ${KNOWN} FROM food_current f WHERE f.id IN (SELECT value FROM json_each(?))`, [
    JSON.stringify(scan.seen.map(({ food_id }) => food_id)),
  ]);
  const known = new Map(facts.map(({ id, ...fact }) => [id, fact]));
  const unknown: Known = { kcal: null, basis: null, image_url: null };
  return { ...scan, seen: scan.seen.map((one) => ({ ...one, ...((one.food_id !== null && known.get(one.food_id)) || unknown) })) };
}

// ------------------------------------------------------------------ La table

export async function putInStock(db: Db, items: readonly StockItem[]): Promise<void> {
  await db.tx((tx) =>
    tx.batch(
      `INSERT INTO stock (place, key, name, food_id, seen_on) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (place, key) DO UPDATE SET name = excluded.name, food_id = excluded.food_id, seen_on = excluded.seen_on`,
      items.map(({ place, key, name, food_id, seen_on }) => [place, key, name, food_id, seen_on]),
    ),
  );
}

export async function takeFromStock(db: Db, place: StockItem['place'], key: string): Promise<void> {
  await db.run('DELETE FROM stock WHERE place = ? AND key = ?', [place, key]);
}

const CUPBOARDS_FILLED = 'cupboard.filled';

/** « épices à chili » : « Épices à chili ». */
export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Les placards de départ (F5) : les ingrédients marqués `placard`, une base une fois. Une seule fois dans la vie de la base : vidés, ils le
 * restent. Rend vrai s'ils viennent d'être remplis.
 */
export const fillCupboards = (db: Db, ingredients: readonly Pick<Ingredient, 'base' | 'cupboard'>[]): Promise<boolean> =>
  db.tx(async (tx) => {
    if (await readState(tx, CUPBOARDS_FILLED)) return false;
    const bases = new Set(ingredients.filter(({ base, cupboard }) => cupboard && !ALWAYS.has(base)).map(({ base }) => base));
    // Ce que l'utilisateur y a déjà mis reste tel quel.
    await tx.batch("INSERT INTO stock (place, key, name) VALUES ('cupboard', ?, ?) ON CONFLICT DO NOTHING", [...bases].map((base) => [base, capital(base)]));
    await writeState(tx, CUPBOARDS_FILLED, true);
    return true;
  });

// ------------------------------------------------------------------ Le scan

type NewPhoto = Pick<FridgePhoto, 'file' | 'width' | 'height'>;

/** Un nouveau scan. L'ancien contenu reste jusqu'à sa première réponse : une photo ratée ne vide pas le frigo. */
export const startScan = (db: Db, day: string, photo: NewPhoto): Promise<void> =>
  db.tx(async (tx) => {
    const before = [...(await stockNow(tx)).fridge];
    await writeState(tx, FRIDGE_SCAN, { day, photos: [{ ...photo, state: 'waiting' }], seen: [], before } satisfies FridgeScan);
  });

/** Une photo de plus, quatre au plus (F1) ; `at` : à la place d'une photo où rien n'a été reconnu. */
export const addPhoto = (db: Db, photo: NewPhoto, at?: number): Promise<void> =>
  db.tx(async (tx) => {
    const scan = await scanOf(tx);
    if (!scan || (at === undefined && scan.photos.length >= MOST_PHOTOS)) return;
    const photos = [...scan.photos];
    photos[at ?? photos.length] = { ...photo, state: 'waiting' };
    await writeState(tx, FRIDGE_SCAN, { ...scan, photos });
  });

/** La prochaine à lire. `running` compte aussi : une photo laissée en route n'a plus d'appel (F8). */
export const nextPhoto = async (db: Db): Promise<FridgePhoto | undefined> =>
  (await scanOf(db))?.photos.find(({ state }) => state === 'waiting' || state === 'running');

/** Où en est cette photo. Rend faux si un autre scan a pris sa place : sa réponse n'intéresse plus personne. */
export const setPhoto = (db: Db, file: string, next: Pick<FridgePhoto, 'state' | 'message' | 'again' | 'answer'>): Promise<boolean> =>
  db.tx(async (tx) => {
    const scan = await scanOf(tx);
    if (!scan?.photos.some((photo) => photo.file === file)) return false;
    const photos = scan.photos.map((photo): FridgePhoto => {
      const { width, height } = photo;
      return photo.file === file ? { file, width, height, ...next } : photo;
    });
    await writeState(tx, FRIDGE_SCAN, { ...scan, photos });
    return true;
  });

/** « Réessayer » : la même photo repart, avec sa réponse si elle est déjà payée. */
export const retryPhoto = async (db: Db, file: string): Promise<void> => {
  const answer = (await scanOf(db))?.photos.find((photo) => photo.file === file)?.answer;
  await setPhoto(db, file, { state: 'waiting', answer });
};

/** Ce qui a été reconnu sur cette photo : la liste se complète, et la première réponse d'un scan remplace l'ancien frigo (F1, F4). */
export const saveSeen = (db: Db, file: string, foods: readonly Omit<Seen, 'photo'>[]): Promise<boolean> =>
  db.tx(async (tx) => {
    if (!(await setPhoto(tx, file, { state: 'done' }))) return false;
    const { before = [], ...scan } = (await scanOf(tx))!;
    for (const key of before) await takeFromStock(tx, 'fridge', key);
    const photo = scan.photos.findIndex((one) => one.file === file);
    const next: FridgeScan = { ...scan, seen: [...scan.seen, ...foods.map((food) => ({ ...food, photo }))] };
    await writeState(tx, FRIDGE_SCAN, next);
    for (const key of new Set(foods.map((food) => food.key))) await settle(tx, next, key);
    return true;
  });

/** La ligne de `stock` suit ce qui a été vu sous cette clé : rien, un aliment, ou plusieurs, et c'est alors la base qui les nomme. */
async function settle(tx: Db, { seen, day }: FridgeScan, key: string): Promise<void> {
  const [first, ...others] = seen.filter((one) => one.key === key);
  if (!first) return takeFromStock(tx, 'fridge', key);
  const same = others.every(({ name }) => nameKey(name) === nameKey(first.name));
  await putInStock(tx, [{ place: 'fridge', key, name: same ? first.name : capital(key), food_id: first.food_id, seen_on: day }]);
}

// ------------------------------------------------------------------ À la main

/** Un aliment du frigo ou des placards. `rank` : ce cadre seulement, son rang dans `seen` ; sinon tous ceux de cette clé. */
export interface Place {
  place: StockItem['place'];
  key: string;
  rank?: number;
}

/** De quoi « Annuler ». */
export interface Taken {
  item: StockItem;
  seen: Seen[];
}

const isAt = ({ place, key, rank }: Place) => (one: Seen, i: number) => place === 'fridge' && one.key === key && (rank === undefined || i === rank);

/** Retire un aliment, et ses cadres avec lui (F3, F4). undefined : il n'y était plus. */
export const takeAway = (db: Db, from: Place): Promise<Taken | undefined> =>
  db.tx(async (tx) => {
    const item = await tx.get<StockItem>('SELECT * FROM stock WHERE place = ? AND key = ?', [from.place, from.key]);
    if (!item) return undefined;
    const scan = await scanOf(tx);
    const seen = scan?.seen.filter(isAt(from)) ?? [];
    if (!scan || !seen.length) await takeFromStock(tx, from.place, from.key);
    else {
      const left = { ...scan, seen: scan.seen.filter((one) => !seen.includes(one)) };
      await writeState(tx, FRIDGE_SCAN, left);
      await settle(tx, left, from.key);
    }
    return { item, seen };
  });

export const putBack = (db: Db, { item, seen }: Taken): Promise<void> =>
  db.tx(async (tx) => {
    await putInStock(tx, [item]);
    const scan = await scanOf(tx);
    if (scan && seen.length) await writeState(tx, FRIDGE_SCAN, { ...scan, seen: [...scan.seen, ...seen] });
  });

/** Un autre aliment à sa place (F4). Ce que Claude avait dit le désigne désormais : la prochaine photo le retrouve (I10). */
export const changeFood = (db: Db, from: Place, food: Pick<StockItem, 'key' | 'name' | 'food_id'>): Promise<void> =>
  db.tx(async (tx) => {
    const old = await tx.get<StockItem>('SELECT * FROM stock WHERE place = ? AND key = ?', [from.place, from.key]);
    if (!old) return;
    const scan = await scanOf(tx);
    const changed = scan?.seen.filter(isAt(from)) ?? [];
    if (!scan || !changed.length) {
      await takeFromStock(tx, from.place, from.key);
      return putInStock(tx, [{ ...old, ...food }]);
    }
    const next = { ...scan, seen: scan.seen.map((one, i) => (isAt(from)(one, i) ? { ...one, ...food } : one)) };
    await writeState(tx, FRIDGE_SCAN, next);
    for (const key of new Set([from.key, food.key])) await settle(tx, next, key);
    if (food.food_id === null) return;
    await tx.batch(
      'INSERT OR REPLACE INTO food_match (name_key, state, brand, food_id) VALUES (?, ?, ?, ?)',
      changed.map(({ said, brand }) => [nameKey(said), SEEN_STATE, nameKey(brand), food.food_id]),
    );
  });

/** Sur une photo de frigo, Claude ne dit pas si c'est cru ou cuit : la mémoire de ses choix a son propre état. */
export const SEEN_STATE: AiLine['etat'] = 'inconnu';

/** « Toujours bon ? » : oui, tout y est encore, à ce jour (F4). */
export async function stillGood(db: Db, day: string): Promise<void> {
  await db.run("UPDATE stock SET seen_on = ? WHERE place = 'fridge'", [day]);
}
