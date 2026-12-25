/** Le décor des maquettes (partie 6, « Contrôle d'image ») : les mêmes repas, donc les mêmes chiffres que doc/specs/v2/maquettes/. */
import { existsSync, readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { NUTRIENTS, type Target, type Values } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { photoOf } from './bibliotheque.ts';

interface Line {
  nom: string;
  grammes: number;
  ciqual?: string;
  pour100?: Values;
}
interface Meal {
  heure: string;
  nom?: string;
  lignes: Line[];
}
interface Decor {
  maintenant: string;
  cible: Target;
  semaine: { jour: string; repas: Meal[] }[];
  jour: Record<'matin' | 'midi' | 'soir', Meal[]>;
  variantes: Record<string, { soir: Meal[] }>;
}

export const decor = JSON.parse(readFileSync('doc/specs/v2/maquettes/decor.json', 'utf8')) as Decor;
export const today = decor.maintenant.slice(0, 10);

/** Remplit la base. `evening` : une variante du soir, « soir noté » ou « budget dépassé ». */
export const mockDay = (evening?: keyof Decor['variantes']) => async (db: Db): Promise<void> => {
  await saveTargets(db, decor.cible, decor.semaine[0]!.jour);
  for (const { jour, repas } of decor.semaine) for (const meal of repas) await note(db, jour, meal);
  const { matin, midi, soir } = decor.jour;
  for (const meal of [...matin, ...midi, ...soir, ...(evening ? decor.variantes[evening]!.soir : [])]) await note(db, today, meal);
};

async function note(db: Db, day: string, { heure, nom = '', lignes }: Meal): Promise<void> {
  const photo = Object.keys(MEAL_PHOTOS).find((name) => name === `${nom || lignes[0]!.nom}.jpg`);
  const entry = await createEntry(db, { day, time: heure, name: nom, ...(photo && { photo_file: photo }) });
  for (const { nom, grammes, ciqual, pour100 } of lignes) {
    const found = ciqual && (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [ciqual]));
    const values = pour100 ?? (Object.fromEntries(NUTRIENTS.map((key) => [key, null])) as unknown as Values);
    const food = found ? found.id : await createFood(db, { name: nom, basis: 'g', ...values, unit: null });
    const line = await addFood(db, entry, food, { quantity: grammes, unit_label: 'g', unit_amount: 1 });
    // Le nom court de la maquette, et non celui de Ciqual.
    await db.run('UPDATE entry_line SET name = ? WHERE id = ?', [nom, line]);
  }
}

// ------------------------------------------------------------------- Images

const IMAGES = 'doc/specs/v2/maquettes/images';
/** Celles de TheMealDB ne sont que sur le PC (doc/specs/v2/maquettes/LISEZMOI.md) : dans une copie du dépôt, une salade les remplace. */
const image = (path: string): Buffer | undefined => (existsSync(`${IMAGES}/${path}`) ? readFileSync(`${IMAGES}/${path}`) : undefined);

/** Les photos des repas du décor, comme si l'utilisateur les avait prises. */
const MEAL_PHOTOS: Record<string, string> = {
  ...{ 'Yaourt grec.jpg': 'yaourt', 'Bol poulet, œuf, chou rouge.jpg': 'bol-poulet' },
  ...{ 'Moussaka.jpg': 'moussaka', 'Bol façon burrito, tortillas.jpg': 'burrito' },
};
const mealPhotos = () =>
  Object.fromEntries(Object.entries(MEAL_PHOTOS).flatMap(([name, file]) => {
    const bytes = image(`plats/${file}.webp`);
    return bytes ? [[name, bytes]] : [];
  }));

/** Le nom d'un ingrédient chez TheMealDB, et sa photo détourée dans les maquettes. */
const CUTOUTS: Record<string, string> = {
  ...{ garlic: 'ail', garlic_clove: 'ail', almonds: 'amandes', dill: 'aneth', aubergine: 'aubergine', avocado: 'avocat', banana: 'banane' },
  ...{ beetroot: 'betterave', minced_beef: 'boeuf-hache', ground_beef: 'boeuf-hache', beef: 'boeuf-hache', broccoli: 'brocoli', butternut_squash: 'butternut', squash: 'butternut', cod: 'cabillaud' },
  ...{ carrots: 'carottes', carrot: 'carottes', mushrooms: 'champignon', red_cabbage: 'chou-rouge', cabbage: 'chou', lemon: 'citron', cucumber: 'concombre' },
  ...{ courgettes: 'courgettes', cumin: 'cumin', shallots: 'echalotes', spinach: 'epinards', raspberries: 'framboises', cheese: 'fromage', parmesan: 'fromage' },
  ...{ feta: 'fromage', swiss_cheese: 'fromage', green_beans: 'haricots-verts', olive_oil: 'huile', kale: 'kale', kiwi: 'kiwi', milk: 'lait', sweetcorn: 'mais', mackerel: 'maquereau' },
  ...{ blueberries: 'myrtilles', turnips: 'navet', walnuts: 'noix', egg: 'oeuf', eggs: 'oeuf', onion: 'oignon', onions: 'oignon', orange: 'orange' },
  ...{ paprika: 'paprika', pasta: 'pates', farfalle: 'pates', spaghetti: 'pates', parsley: 'persil', pears: 'poire', pear: 'poire', leek: 'poireau', chickpeas: 'pois-chiches', red_pepper: 'poivron' },
  ...{ apple: 'pomme', apples: 'pomme', potatoes: 'pommes-de-terre', pumpkin: 'potiron', chicken: 'poulet', chicken_breast: 'poulet', quinoa: 'quinoa' },
  ...{ rice: 'riz', lettuce: 'salade', salmon: 'saumon', tomatoes: 'tomates', tomato: 'tomates', greek_yogurt: 'yaourt-nature', yogurt: 'yaourt-nature' },
};
/** Les recettes de bibliotheque.ts qui ont une photo dans les maquettes. */
const PLATES: Record<string, string> = {
  ...{ 53006: 'moussaka', 53489: 'moussaka-pdt', 52959: 'saumon-quinoa', 52960: 'saumon-pois-chiches', 52841: 'soupe-tomate', 52908: 'courge-kale' },
  ...{ 52915: 'omelette', 53011: 'poulet-avocat', 52855: 'bol-fruits', 52815: 'curry', 53210: 'veloute', 53067: 'assiette-legumes', 53222: 'shakshuka' },
  ...{ 52773: 'poulet-sesame', 52852: 'poke', 52893: 'framboises' },
};
const PACKS: Record<string, string> = { '330/274/004/4786': 'moussaka', '330/274/004/7534': 'lasagnes' };

/** Les photos du réseau, servies depuis les maquettes. À appeler avant d'ouvrir l'appli, ou juste après openApp. */
export async function mockPictures(page: Page): Promise<void> {
  const serve = (pattern: string, find: (url: string) => string | undefined) =>
    page.route(pattern, (route) => {
      const path = find(decodeURIComponent(route.request().url()));
      const body = path && (image(path) ?? image('plats/salade-verte.webp'));
      return body ? route.fulfill({ body, headers: { 'access-control-allow-origin': '*' } }) : route.abort();
    });
  await serve('https://www.themealdb.com/images/ingredients/*', (url) => {
    const file = CUTOUTS[url.match(/([^/]+)-small\.png$/)?.[1]?.toLowerCase() ?? ''];
    return file && `aliments/${file}.webp`;
  });
  await serve('https://www.themealdb.com/images/media/meals/**', (url) => {
    const [, file] = Object.entries(PLATES).find(([id]) => url.startsWith(photoOf(id))) ?? [];
    return file && `plats/${file}.webp`;
  });
  await serve('https://images.openfoodfacts.org/**', (url) => {
    const [, file] = Object.entries(PACKS).find(([code]) => url.includes(code)) ?? [];
    return file && `produits/${file}.jpg`;
  });
}

// ------------------------------------------------------------ Ouvrir, photographier

/** L'appli dans la journée des maquettes. `more` : ce que le décor ajoute, ou `library` pour les écrans de recettes. */
export async function openDay(page: Page, evening?: keyof Decor['variantes'], more: { library?: boolean; also?: (db: Db) => Promise<void> } = {}): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const seed = async (db: Db) => {
    await mockDay(evening)(db);
    await more.also?.(db);
  };
  await openApp(page, { now: decor.maintenant, seed, photos: mealPhotos(), ...(more.library && { library: true }) });
  await mockPictures(page);
  await expect(page.locator('svg[data-blocks]').first()).toBeVisible();
  await notch(page);
}

/** Une capture au nom de sa maquette, que `npm run maquettes` compare. */
export async function shoot(page: Page, name: string, clip?: { x: number; y: number; width: number; height: number }): Promise<void> {
  await page.evaluate(() => Promise.allSettled([...document.images].map((image) => image.decode()))); // l'image arrivée n'est pas toujours peinte
  await page.screenshot({ path: `.captures/maquettes/${name}.png`, animations: 'disabled', ...(clip && { clip }) });
}

/** Une marge haute de 54 px remplace l'encoche des maquettes ; `bottom`, la marge basse sous l'action d'une fiche, 14, ou d'une feuille, 16. À appeler une fois l'appli ouverte. */
export async function notch(page: Page, bottom = 0): Promise<void> {
  await page.addStyleTag({ content: `:root { --safe-top: 54px !important; --safe-bottom: ${bottom}px !important; }` });
  await page.evaluate(() => document.fonts.ready);
}
