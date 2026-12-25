/**
 * Recette de la V2, « suivi » : ce que l'appli montre, garde et laisse sortir. Écrite d'après le PRD, sans lire le code de l'appli ; chaque nombre
 * attendu est refait à la main dans le commentaire qui le précède.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import type { Db } from '../src/db/db.ts';
import { weigh, setGoalFat, chooseGoal, writeBody } from '../src/db/body.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { addRecipeFood, createRecipe } from '../src/db/recipes.ts';
import { applyProposal } from '../src/db/setups.ts';
import { writeState } from '../src/db/state.ts';
import { putInStock } from '../src/db/stock.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openSchema } from '../src/db/migrate.ts';
import { openNode } from '../src/db/node.ts';
import { classify } from '../src/recipes/classify.ts';
import { buildRecipe, readMeals, type RecipeFood } from '../src/recipes/library.ts';
import type { RecipeTables } from '../src/recipes/tables.ts';
import { loadLibrary, openApp, plus, skipWelcome } from './app.ts';
import { photoOf, serveLibrary, STEPS } from './bibliotheque.ts';
import { fakeClaude, meal } from './claude.ts';
import { simulateOff } from './off.ts';
import { publish } from './publication.ts';

const TODAY = '2026-12-25';
const now = `${TODAY}T12:40`;
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const KEY = 'sk-ant-essai-tres-secret';
/** Un pixel : assez pour une photo. */
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name }).click();
/** Revient, par le geste retour, au premier écran qui porte les onglets. */
async function surface(page: Page): Promise<void> {
  const tabs = page.getByRole('navigation', { name: 'Onglets' });
  await expect(async () => {
    if (!(await tabs.isVisible())) await page.goBack();
    await expect(tabs).toBeVisible({ timeout: 300 });
  }).toPass();
}
const section = (page: Page, name: string) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name, exact: true }) });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
/** Le groupe « Aliment par aliment » de la feuille d'ajout (A18). */
const byRecipe = (page: Page) => page.getByRole('dialog').locator('section').filter({ has: page.getByRole('heading', { name: 'Aliment par aliment' }) });
const flat = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Les octets d'une base écrite dans Node, telle que la laisse une version donnée. */
async function baseFile(fill: (db: Db) => Promise<void>, migrations?: []): Promise<Buffer> {
  const folder = await mkdtemp(join(tmpdir(), 'kcal-'));
  const db = openNode(join(folder, 'base.db'));
  try {
    await openSchema(db, migrations && { migrations });
    await db.tx(fill); // en une fois : la table Ciqual entière s'y écrit parfois
  } finally {
    await db.close();
  }
  const bytes = await readFile(join(folder, 'base.db'));
  await rm(folder, { recursive: true });
  return bytes;
}

/** Lit une base dans Node. */
async function readBase<T>(bytes: Buffer, read: (db: Db) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'kcal-'));
  await writeFile(join(folder, 'base.db'), bytes);
  const db = openNode(join(folder, 'base.db'));
  try {
    return await read(db);
  } finally {
    await db.close();
    await rm(folder, { recursive: true });
  }
}

/** L'appli s'ouvre sur cette base, déjà sur l'iPhone. */
async function openWith(page: Page, bytes: Buffer, at = now, library = false): Promise<void> {
  await openApp(page, { now: at, library, storage: 'indexeddb' });
  await page.route('**/ancienne.db', (route) => route.fulfill({ body: bytes }));
  await page.route('**/vide.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await plus(page).waitFor();
  await page.goto('./vide.html');
  await page.evaluate(async () => {
    const file = new Uint8Array(await (await fetch('./ancienne.db')).arrayBuffer());
    const opening = indexedDB.open('kcalculator', 1);
    await new Promise((resolve) => (opening.onsuccess = resolve));
    const writing = opening.result.transaction('files', 'readwrite');
    writing.objectStore('files').put(file, 'base');
    await new Promise((resolve) => (writing.oncomplete = resolve));
    opening.result.close();
  });
  await page.goto('./');
  await plus(page).waitFor();
}

async function importFile(page: Page, buffer: Buffer): Promise<void> {
  await tab(page, 'Réglages');
  const picking = page.waitForEvent('filechooser');
  await button(page, 'Importer').click();
  await (await picking).setFiles({ name: 'kcalculator-2026-12-20.db', mimeType: 'application/octet-stream', buffer });
  await button(page, 'Remplacer').click();
  await expect(page.getByText(/entrées importées/)).toBeVisible();
}

async function exported(page: Page): Promise<Buffer> {
  await tab(page, 'Réglages');
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Exporter').click()]);
  return readFile((await download.path())!);
}

// ------------------------------------------------------- Une base de la V1, ses goûters et ses jours passés

/** Le jour où cette base s'ouvre : un samedi, pour que ses cinq derniers jours tiennent dans la même semaine du bandeau. */
const SATURDAY = '2026-12-26';
/** Une semaine de la V1 : quatre repas par jour, goûter compris. [heure, repas, portions, lignes [aliment, quantité, g par unité]]. */
const OLD_WEEK: Record<string, [time: string, meal: string, portions: number, lines: [food: number, quantity: number, amount: number][]][]> = {
  // 1 : 100 kcal ; 2 : 57, à la pièce de 120 g ; 3 : sans calories connues ; 4 : 400.
  [addDays(SATURDAY, -5)]: [['08:10', 'breakfast', 1, [[1, 300, 1]]], ['12:30', 'lunch', 2, [[1, 350, 1]]], ['16:10', 'snack', 1, [[2, 2, 120]]], ['20:15', 'dinner', 1, [[1, 700, 1]]]],
  [addDays(SATURDAY, -4)]: [['10:45', 'snack', 1, [[4, 50, 1]]], ['13:05', 'lunch', 1.5, [[1, 600, 1]]], ['17:20', 'snack', 0.5, [[4, 100, 1], [2, 1, 120]]]],
  [addDays(SATURDAY, -3)]: [['12:00', 'lunch', 1, [[1, 1961, 1]]]],
  [addDays(SATURDAY, -2)]: [['12:00', 'lunch', 1, [[1, 900, 1], [3, 80, 1]]], ['16:30', 'snack', 1, [[4, 30, 1]]]],
  [addDays(SATURDAY, -1)]: [['12:00', 'lunch', 1, [[1, 2100, 1]]], ['16:00', 'snack', 1, [[4, 40, 1]]]],
};
const FOODS: Record<number, [name: string, kcal: number | null, protein: number | null, carbs: number | null, fat: number | null]> = {
  1: ['Plat témoin', 100, 5, 11, 4],
  2: ['Pomme témoin', 57, 0.3, 12, 0.2],
  3: ['Confiture sans étiquette', null, null, null, null],
  4: ['Gâteau témoin', 400, 6, 55, 17],
};
async function oldWeek(db: Db): Promise<void> {
  await db.run("INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Mes cibles', 1961, 192, 136, 72)");
  await db.run(
    "INSERT INTO target_period (from_day, setup_id, setup_name, kcal, protein, carbs, fat) VALUES ('2026-12-01', 1, 'Mes cibles', 2100, 150, 240, 60), (?, 1, 'Mes cibles', 1961, 192, 136, 72)",
    [addDays(SATURDAY, -3)],
  );
  for (const [id, [name, ...values]] of Object.entries(FOODS)) await db.run("INSERT INTO food (id, source, name, kcal, protein, carbs, fat) VALUES (?, 'personal', ?, ?, ?, ?, ?)", [Number(id), name, ...values]);
  for (const [day, meals] of Object.entries(OLD_WEEK)) {
    for (const [time, kind, portions, lines] of meals) {
      const { lastId } = await db.run('INSERT INTO entry (day, time, meal, portions) VALUES (?, ?, ?, ?)', [day, time, kind, portions]);
      for (const [position, [food, quantity, amount]] of lines.entries()) {
        const [name, ...values] = FOODS[food]!;
        await db.run(
          'INSERT INTO entry_line (entry_id, position, food_id, name, quantity, unit_label, unit_amount, kcal, protein, carbs, fat) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [lastId, position, food, name, quantity, amount === 1 ? 'g' : 'pomme', amount, ...values],
        );
      }
    }
  }
  await db.run("INSERT INTO weighing (day, kg) VALUES ('2026-12-01', 82), ('2026-12-20', 80.4)");
  await db.run("INSERT INTO app_state (key, value) VALUES ('weight.goal', '76')");
  await db.run("INSERT INTO water (day, ml) VALUES (?, 750)", [addDays(SATURDAY, -1)]);
}

/** Ce que l'accueil dit d'un jour : son addition, ses trois sections, le mot de son anneau. */
async function readDay(page: Page, day: string) {
  const long = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day));
  const dot = page.getByRole('main').getByRole('button', { name: new RegExp(`^${long}, `, 'i') }).first();
  await dot.click();
  await expect(dot).toHaveAttribute('aria-pressed', 'true');
  const title = day === addDays(SATURDAY, -1) ? 'Hier' : new RegExp(`^${long}$`, 'i');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
  const total = async (name: string) => flat(await section(page, name).locator('[class*=heading]').innerText()).replace(/^\S+ ?/, '');
  return {
    addition: flat(await page.getByRole('main').getByRole('button', { name: /^\d.\d{3} (\+|−)/ }).first().innerText()),
    ...{ matin: await total('Matin'), midi: await total('Midi'), soir: await total('Soir') },
    anneau: (await dot.getAttribute('aria-label'))!.replace(/^[^,]+, /, ''),
  };
}
/** Les repas et leurs lignes, colonne par colonne, telles que la V1 les connaît. */
const oldRows = (bytes: Buffer) =>
  readBase(bytes, async (db) => ({
    entries: await db.all('SELECT id, day, time, meal, name, portions, needs_review, photo_file, created_at FROM entry ORDER BY id'),
    lines: await db.all('SELECT id, entry_id, position, name, quantity, unit_label, unit_amount, basis, kcal, protein, carbs, fat, fiber, sugars, salt, origin FROM entry_line ORDER BY id'),
    targets: await db.all('SELECT from_day, kcal, protein, carbs, fat, rollover_cap FROM target_period ORDER BY from_day'),
    weighings: await db.all('SELECT day, kg FROM weighing ORDER BY day'),
  }));

/**
 * Refait à la main. − 5 j : 300 ; 2 × 350 = 700, et 2 pommes de 120 g à 57 = 136,8 ; 700 : 1 836,8 sur 2 100, 87 %. − 4 j : 200 + 1,5 × 600 +
 * 0,5 × (400 + 68,4) = 1 334,2, tout à midi, un goûter de 10 h 45 compris. − 3 j : 1 961 sur 1 961. − 2 j : 900 + 120, et une ligne inconnue.
 * − 1 j : 2 100 + 160 = 2 260, 115 % de 1 961.
 */
const OLD_DAYS = [
  { addition: '2 100 − 1 837', matin: '300 kcal', midi: '837 kcal', soir: '700 kcal', anneau: 'en dessous du budget ou incomplet' },
  { addition: '2 100 − 1 334', matin: '', midi: '1 334 kcal', soir: '', anneau: 'en dessous du budget ou incomplet' },
  { addition: '1 961 − 1 961', matin: '', midi: '1 961 kcal', soir: '', anneau: 'dans le budget' },
  { addition: '1 961 − 1 020', matin: '', midi: 'au moins 1 020 kcal', soir: '', anneau: 'en dessous du budget ou incomplet' },
  { addition: '1 961 − 2 260', matin: '', midi: '2 260 kcal', soir: '', anneau: 'au-dessus du budget' },
];

test('règle 5 J6 D14 une base de la première version avec des goûters, ouverte puis importée : aucun jour passé ne change', async ({ page, browser }, info) => {
  const file = await baseFile(oldWeek, []);
  await openWith(page, file, `${SATURDAY}T12:40`);
  for (const [i, wanted] of OLD_DAYS.entries()) expect.soft(await readDay(page, addDays(SATURDAY, i - 5)), `ouverte, il y a ${5 - i} jours`).toEqual(wanted);
  const saved = await exported(page);
  expect(await oldRows(saved), 'le goûter reste un goûter').toEqual(await oldRows(file));

  const { baseURL, viewport, locale, timezoneId, isMobile, hasTouch } = info.project.use;
  const other = await (await browser.newContext({ baseURL: baseURL!, viewport: viewport!, locale: locale!, timezoneId: timezoneId!, isMobile: isMobile!, hasTouch: hasTouch!, serviceWorkers: 'block' })).newPage();
  await openApp(other, { now: `${SATURDAY}T12:40`, storage: 'indexeddb' });
  await importFile(other, file);
  await tab(other, 'Accueil');
  for (const [i, wanted] of OLD_DAYS.entries()) expect.soft(await readDay(other, addDays(SATURDAY, i - 5)), `importée, il y a ${5 - i} jours`).toEqual(wanted);
  expect(await oldRows(await exported(other))).toEqual(await oldRows(file));
  await tab(other, 'Analyse');
  await other.getByRole('radio', { name: 'Corps' }).check({ force: true });
  await expect(other.getByRole('button', { name: /^Visé : 76\skg$/ }), 'l’objectif de la V1').toBeVisible();
  await other.context().close();
});

// ------------------------------------------------------- Ce qui sort de l'iPhone : la sauvegarde, et chaque appel

const FRENCH = ['Laver puis couper le tout.', 'Cuire vingt minutes doucement.', 'Servir tiède, à table.'];
/** La page d'un lien, telle que Claude la lit. */
const PAGE = {
  ...{ statut: 'ok', message: '', titre: 'Riz au beurre', portions: 2, portions_estimees: false, minutes: 25 },
  ingredients: [
    { nom: 'riz blanc', termes: [], etat: 'sec', quantite: '300 g', grammes: 300 },
    { nom: 'beurre doux', termes: [], etat: 'inconnu', quantite: '20 g', grammes: 20 },
  ],
};
const seen = (nom: string) => ({ nom, termes: [], alternatives: [], marque: '', photo: 1, boite: { x1: 0, y1: 0, x2: 1, y2: 1 } });
/** Les seuls hôtes que cite le PRD (parties 8, 9, 10, 12 et 16). */
const HOSTS = ['localhost', 'world.openfoodfacts.org', 'search.openfoodfacts.org', 'images.openfoodfacts.org', 'www.themealdb.com', 'api.anthropic.com'];

test('D6 D16 D17 I1 partie 16 après avoir tout utilisé, la sauvegarde n’a ni clé, ni image, ni texte de TheMealDB ; aucun appel hors des hôtes du PRD', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const asked: { url: string; body: string; headers: Record<string, string> }[] = [];
  page.on('request', (request) => asked.push({ url: request.url(), body: request.postData() ?? '', headers: request.headers() }));
  await fakeClaude(
    page,
    ({ usage, text, photo, body }) => {
      if (usage === 'choix') return { choix: [...text.matchAll(/^Ligne (\d+)\./gm)].map(([, ligne]) => ({ ligne: Number(ligne), candidat: 1 })) };
      if (usage === 'analyse') return meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 });
      if (photo) return { statut: 'ok', message: '', aliments: [seen('tomate'), seen('œuf'), seen('beurre')] };
      return JSON.stringify(body).includes('web_fetch') ? PAGE : { etapes: FRENCH };
    },
    { key: KEY },
  );
  await openApp(page, { now: `${TODAY}T19:10`, library: true, seed: (db) => saveTargets(db, CUT, '2026-12-01') });
  await page.route(/^https:\/\/(www\.themealdb\.com|images\.openfoodfacts\.org)\/images\//, (route) => route.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  await loadLibrary(page);

  // Une recette de la bibliothèque : notée, étoilée, ses étapes traduites, puis modifiée.
  await plus(page).click();
  await search(page).fill('moussaka');
  await button(page, 'Ajouter Moussaka').click();
  await search(page).fill('moussaka');
  await byRecipe(page).getByRole('button', { name: /^Moussaka 1 part/ }).click();
  await button(page, 'Mettre en favori').click();
  await page.getByRole('radio', { name: 'Étapes' }).check();
  await expect(page.getByText(FRENCH[0]!)).toBeVisible();
  await button(page, 'Modifier la recette').click();
  await page.getByRole('textbox', { name: 'Temps' }).fill('45');
  await page.getByRole('textbox', { name: 'Temps' }).blur();
  await page.waitForTimeout(400);
  await page.goBack();
  await page.goBack();
  await page.getByRole('dialog').getByRole('button', { name: 'Terminé', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Un lien, puis le frigo, puis un repas en photo.
  await tab(page, 'Recettes');
  await button(page, 'Mes recettes').click();
  await button(page, 'Ajouter une recette').click();
  await button(page, 'Coller un lien').click();
  await page.getByRole('textbox', { name: 'Adresse de la recette' }).fill('exemple.fr/riz');
  await button(page, 'Lire la page').click();
  await expect(page.getByRole('textbox', { name: 'Nom', exact: true })).toHaveValue('Riz au beurre');
  await button(page, 'Enregistrer').click();
  await expect(page.getByRole('region', { name: 'Riz au beurre' })).toBeVisible();
  await surface(page);
  await tab(page, 'Accueil');
  await tab(page, 'Recettes');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, /^Scanner mon frigo/).click()]);
  await chooser.setFiles('doc/specs/v2/maquettes/images/frigo.jpg');
  await expect(page.getByRole('heading', { name: '3 aliments reconnus' })).toBeVisible();
  await surface(page);
  await tab(page, 'Accueil');
  await plus(page).click();
  const [camera] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Photo du plat').click()]);
  await camera.setFiles('doc/specs/v2/maquettes/images/frigo.jpg');
  await expect(section(page, 'Soir').getByRole('button', { name: /^riz blanc, / })).toBeVisible();

  const file = await exported(page);
  const holds = (text: string) => file.includes(Buffer.from(text));
  const kept = await readBase(file, async (db) => ({
    stock: (await db.all("SELECT key FROM stock WHERE place = 'fridge'")).length,
    recipes: (await db.all('SELECT id FROM recipe')).length,
    stars: (await db.all('SELECT ref FROM recipe_star UNION ALL SELECT id FROM recipe WHERE is_favorite')).length, // modifiée, elle garde son étoile (R12)
    entries: (await db.all('SELECT id FROM entry')).length,
  }));
  expect(kept, 'D17 frigo, recettes, étoiles et repas y sont').toEqual({ stock: 3, recipes: 2, stars: 1, entries: 2 });
  expect(holds(KEY), 'la clé').toBe(false);
  for (const [name, bytes] of Object.entries({ JPEG: [0xff, 0xd8, 0xff], PNG: [0x89, 0x50, 0x4e, 0x47], WebP: [0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38] })) expect(file.includes(Buffer.from(bytes)), name).toBe(false);
  for (const text of [...STEPS, ...FRENCH, 'Recipe 53006', photoOf('53006'), 'themealdb', 'example.org/recipes', 'data:image']) expect.soft(holds(text), text).toBe(false);

  const hosts = [...new Set(asked.filter(({ url }) => url.startsWith('http')).map(({ url }) => new URL(url).hostname))];
  expect(hosts.filter((host) => !HOSTS.includes(host))).toEqual([]);
  for (const { url, body, headers } of asked) {
    const host = new URL(url).hostname;
    if (host !== 'api.anthropic.com') expect.soft(`${url} ${body} ${JSON.stringify(headers)}`.includes(KEY), `la clé vers ${host}`).toBe(false);
  }
});

// ------------------------------------------------------- Les chiffres, refaits à la main

const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
/** Un gramme vaut une calorie, 0,05 g de protéines, 0,11 de glucides, 0,04 de lipides. */
const plain = (db: Db) => createFood(db, { name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4, fiber: null, sugars: null, salt: null, unit: null });
const blocks = async (page: Page) => (await page.locator('svg[data-blocks]').first().getAttribute('data-blocks'))!.split(' ').reduce<Record<string, number>>((all, one) => ({ ...all, [one]: (all[one] ?? 0) + 1 }), {});

/** Un bloc vaut 98,05 kcal. 314 : 3,2 ; 1 041 : 10,6 ; 1 384 : 14,1. Dépassé, il vaut 2 081 ÷ 20 = 104,05 : 3,02 ; 10,0 ; le budget à 18,8. */
for (const [soir, wanted, number, legend] of [
  [0, { morning: 3, noon: 8, empty: 9 }, '920 kcal restantes', 'Matin 314 Midi 727 Reste 920'],
  [343, { morning: 3, noon: 8, evening: 3, empty: 6 }, '577 kcal restantes', 'Matin 314 Midi 727 Soir 343 Reste 577'],
  [1040, { morning: 3, noon: 7, evening: 9, over: 1 }, '120 kcal de trop', 'Matin 314 Midi 727 Soir 1 040 Trop 120'],
] as const) {
  test(`J32 budget 1 961, 314 le matin, 727 à midi, ${soir} le soir : « ${number} »`, async ({ page }) => {
    await openApp(page, {
      now: `${TODAY}T20:10`,
      seed: async (db) => {
        await saveTargets(db, CUT, '2026-12-01');
        const food = await plain(db);
        for (const [time, grams] of [['08:00', 314], ['12:30', 727], ['19:30', soir]] as const) if (grams) await addFood(db, await createEntry(db, { day: TODAY, time }), food, g(grams));
      },
    });
    await expect(page.locator('svg[data-blocks]').first()).toBeVisible();
    expect(await blocks(page)).toEqual(wanted);
    const pages = page.getByRole('group', { name: 'Calories et macros' });
    await expect(pages.getByRole('button', { name: /^\d/ }).first()).toHaveText(new RegExp(number.replace(/ /g, '\\s*')));
    expect(flat(await pages.locator('p').first().innerText())).toBe(legend);
  });
}

test('J32 20 kcal le matin : un bloc beurre, dix-neuf vides ; J33 211 g de glucides sur 136 : « + 75 g », un filet à 64 %, le reste hachuré', async ({ page }) => {
  await openApp(page, {
    now: `${TODAY}T20:10`,
    seed: async (db) => {
      await saveTargets(db, CUT, '2026-12-01');
      const [food, sugar] = [await plain(db), await createFood(db, { name: 'Sucre témoin', basis: 'g', kcal: 0, protein: 0, carbs: 100, fat: 0, fiber: null, sugars: null, salt: null, unit: null })];
      // 20 g de plat portent 2,2 g de glucides : 208,8 de sucre font 211.
      await addFood(db, await createEntry(db, { day: TODAY, time: '08:00' }), food, g(20));
      for (const minute of [10, 20, 30, 40, 50]) await addFood(db, await createEntry(db, { day: TODAY, time: `08:${minute}` }), sugar, g(41.76)); // de quoi défiler
    },
  });
  await expect(page.locator('svg[data-blocks]').first()).toBeVisible();
  expect(await blocks(page)).toEqual({ morning: 1, empty: 19 });
  await page.getByRole('main').locator('[data-scroll]').first().evaluate((el) => el.scrollTo(0, 600));
  const band = page.getByRole('button', { name: /^Aujourd'hui, il te reste 1.941 kcal/ });
  await expect(band).toBeVisible();
  await expect(band).toContainText(/Glucides\s*\+\s75\sg/);
  const line = band.locator('[class*=line]').nth(1);
  const [whole, filled] = await line.evaluate((el) => [el.getBoundingClientRect().width, el.firstElementChild!.getBoundingClientRect().width]);
  expect(Math.round((100 * filled!) / whole!)).toBe(64);
  await expect(line).toHaveCSS('background-image', /gradient/);
});

/** Pour 100 g : calories, protéines, glucides, lipides. */
const PLATE: Record<string, [family: string, kcal: number, protein: number, carbs: number, fat: number]> = {
  'pain complet': ['whole_grain', 240, 9, 45, 2], riz: ['refined_grain', 150, 3, 33, 0], légume: ['vegetable', 25, 1, 4, 0], fruit: ['fruit', 50, 1, 12, 0],
  jus: ['juice', 45, 0, 10, 0], lentilles: ['legume', 120, 9, 16, 1], poisson: ['fish', 160, 20, 0, 9], poulet: ['poultry', 150, 30, 0, 3],
  bœuf: ['red_meat', 200, 26, 0, 11], jambon: ['cold_cuts', 120, 20, 1, 4], yaourt: ['dairy', 60, 4, 5, 3], huile: ['olive_oil', 900, 0, 0, 100],
  beurre: ['other_fat', 750, 1, 0, 82], noix: ['nut', 650, 15, 10, 60],
};
/** Cinq jours complets sur sept : − 2 j a une ligne sans calories, − 1 j est vide. */
const MY_WEEK = [
  'pain complet 100, beurre 10, jus 200 | poulet 150, riz 200, légume 200, huile 10 | poisson 120, légume 150, huile 10, yaourt 125',
  'pain complet 100, beurre 10, fruit 100 | bœuf 150, riz 200, légume 100 | lentilles 200, légume 100, huile 10',
  'pain complet 50, beurre 10 | jambon 60, riz 150, légume 150, beurre 10 | poisson 40, riz 200, légume 100',
  'yaourt 125, fruit 150, noix 30 | poulet 40, jambon 20, riz 200, légume 80 | lentilles 70, riz 100, légume 120, huile 10',
  'pain complet 100, beurre 10, jus 100 | poisson 150, riz 150, légume 250, huile 10 | bœuf 100, riz 200, légume 100, yaourt 125',
];
async function myWeek(db: Db): Promise<void> {
  await saveTargets(db, CUT, '2026-12-01');
  const ids: Record<string, number> = {};
  for (const [name, [family, kcal, protein, carbs, fat]] of Object.entries(PLATE)) ids[name] = await createFood(db, { name, family: family as never, basis: 'g', kcal, protein, carbs, fat, fiber: null, sugars: null, salt: null, unit: null });
  for (const [i, day] of MY_WEEK.entries())
    for (const [n, foods] of day.split(' | ').entries()) {
      const entry = await createEntry(db, { day: addDays(TODAY, i - 7), time: ['08:00', '12:30', '19:30'][n]! });
      for (const item of foods.split(', ')) {
        const [, name = '', grams] = /^(.+) (\d+)$/.exec(item)!;
        await addFood(db, entry, ids[name]!, g(Number(grams)));
      }
    }
  const unknown = await createFood(db, { name: 'Reste sans étiquette', basis: 'g', kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null, unit: null });
  const entry = await createEntry(db, { day: addDays(TODAY, -2), time: '12:30' });
  await addFood(db, entry, ids.poisson!, g(400));
  await addFood(db, entry, unknown, g(100));
}

test('S3 S18 à S23 une semaine inventée, refaite à la main : style, origines, curseurs, neuf repères, moyennes et pistes', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T12:40`, seed: myWeek });
  await tab(page, 'Analyse');
  const main = page.getByRole('main');
  await expect(main.getByText('5 jours comptés sur 7')).toBeVisible();
  // Six repères atteints : méditerranéen. 6 348,5 kcal pour 4 955 g hors jus, 1,28 : ni léger, ni riche. Poisson 19 % contre 41 % de viande.
  await expect(page.getByRole('region', { name: 'Ton style' }).getByRole('heading')).toHaveText('Méditerranéen');
  await expect(button(page, /^6 repères sur 9/)).toBeVisible();
  // Protéines : végétal 118,3 g ; poisson 62 ; volaille 57 ; laitages 15 ; viande rouge et charcuterie 81 ; en tout 333,3.
  const shares = await main.getByRole('listitem').filter({ hasText: /^\d+\s*% (Végétal|Poisson|Volaille|Laitages|Œufs|Viande rouge)$/ }).allInnerTexts();
  expect(shares.map(flat).sort()).toEqual(['0 % Œufs', '17 % Volaille', '19 % Poisson', '24 % Viande rouge', '35 % Végétal', '5 % Laitages'].sort());
  // Poisson 120 et 150 g : 2 fois en 5 jours. Viande 150, 150, 60, 40 + 20 et 100 g : 5 fois.
  await expect(main.getByText(/^Poisson 2,8 fois, viande 7 fois par semaine$/)).toBeVisible();
  await expect(main.getByText(/^35\s% de protéines végétales$/)).toBeVisible();
  await expect(main.getByText(/^1,3 kcal par gramme, 1\s297 par jour$/)).toBeVisible();
  // 333,8 g de protéines, 799,25 de glucides, 194,25 de lipides en cinq jours.
  const means = flat(await main.innerText());
  for (const text of ['1 297 kcal', '67', '160', '39']) expect.soft(means).toContain(text);
  await button(page, /^6 repères sur 9/).click();
  await expect(page.getByRole('list', { name: 'Repères' }).getByRole('img')).toHaveCount(9);
  const said = (await page.getByRole('list', { name: 'Repères' }).getByRole('img').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!))).map(flat);
  expect(said).toEqual([
    ...['Légumes, 3,4 par jour, repère atteint', 'Céréales complètes, 1,4 par jour, repère atteint', 'Poisson, 2,8 par semaine, repère atteint'],
    ...["Huile d'olive, 55 % des graisses, repère atteint", 'Viande rouge, 350 g par semaine, repère atteint', 'Charcuterie, 112 g par semaine, repère atteint'],
    ...['Fruits, 1 par jour, repère 2', 'Légumes secs, 1,4 par semaine, repère 2', 'Fruits à coque, 1,4 poignée par semaine, repère 3'],
  ]);
  // Manqués de 53, 50 et 30 % : les fruits à coque, puis les fruits.
  await expect(button(page, /^Fruits à coque\s: \+\s2 poignées /)).toBeVisible();
  await expect(button(page, /^Fruits\s: \+\s1 par jour /)).toBeVisible();
  await expect(button(page, /^Légumes secs\s:/)).toHaveCount(0);
});

// ------------------------------------------------------- J31 : la section choisie vaut pour tout ce qui naît de la feuille

test('J31 I4 I5 R11 A10 le + du matin, à 14 h 32 : tout ce qui en naît va au matin, à 8 h', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await simulateOff(page, { '3017620422003': 'Pâte à tartiner' });
  const calls = await fakeClaude(page, ({ usage, text }) =>
    usage === 'choix' ? { choix: [...text.matchAll(/^Ligne (\d+)\./gm)].map(([, ligne]) => ({ ligne: Number(ligne), candidat: 1 })) } : { ...meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }), nom_entree: `Par Claude ${calls.length}` },
  );
  await openApp(page, { now: `${TODAY}T14:32`, library: true, seed: (db) => saveTargets(db, CUT, '2026-12-01') });
  await loadLibrary(page);
  const morning = section(page, 'Matin');
  const open = async () => {
    await morning.getByRole('button', { name: 'Ajouter au matin' }).click();
    await expect(page.getByRole('dialog').getByRole('radio', { name: 'Matin' })).toBeChecked();
  };
  const done = async () => {
    await page.getByRole('dialog').getByRole('button', { name: 'Terminé', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  };
  const noted = (name: RegExp) => expect.soft(morning.getByRole('button', { name }), String(name)).toBeVisible();

  await open();
  await search(page).fill('banane');
  await page.getByRole('button', { name: /^Ajouter Banane/ }).first().click();
  await done();
  await noted(/^Banane[^,]*, 08:00, /);

  await open();
  await search(page).fill('omelette aux fines');
  await byRecipe(page).getByRole('button', { name: /^Omelette aux fines herbes 1 part/ }).click();
  await button(page, 'Ajouter au matin').last().click();
  await done();
  await noted(/^Omelette aux fines herbes, 08:00, /);

  await open();
  await button(page, 'Code-barres').click();
  await button(page, 'Taper le code').click();
  await page.locator('input[inputmode=numeric]').fill('3017620422003');
  await button(page, 'Chercher').click();
  await page.getByRole('dialog', { name: 'Produit' }).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await noted(/^Pâte à tartiner, 08:00, /);

  await open();
  await button(page, 'Décrire').click();
  await page.getByRole('textbox', { name: 'Décris ton repas' }).fill('du riz blanc');
  await button(page, 'Détailler avec Claude').click();
  await noted(/^du riz blanc, 08:00, /);

  await open();
  const [camera] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Photo du plat').click()]);
  await camera.setFiles('doc/specs/v2/maquettes/images/frigo.jpg');
  await expect(morning.getByRole('listitem')).toHaveCount(5);
  await expect(section(page, 'Midi').getByRole('listitem'), 'rien à midi').toHaveCount(0);

  await open();
  await page.getByRole('dialog').getByRole('button', { name: 'Ajouter Omelette aux fines herbes' }).click();
  await done();
  await expect(morning.getByRole('button', { name: /^Omelette aux fines herbes, 08:00, / }), 'A10 de « Récents »').toHaveCount(2);
  await expect(section(page, 'Midi').getByRole('listitem')).toHaveCount(0);
});

// ------------------------------------------------------- Le frigo ne se vide pas seul

const inFridge = (name: string, day: string) => ({ place: 'fridge' as const, key: name.toLowerCase(), name, food_id: null, seen_on: day });
const myFridge = async (db: Db) => {
  await saveTargets(db, CUT, '2026-12-01');
  await putInStock(db, ['Tomate', 'Œuf', 'Poivron', 'Beurre'].map((name) => inFridge(name, addDays(TODAY, -1))));
};
const fridgeList = (page: Page) => page.getByRole('list', { name: 'Dans mon frigo' }).getByRole('listitem');
async function toFridgeList(page: Page): Promise<void> {
  await tab(page, 'Recettes');
  await button(page, /^Scanner mon frigo/).click();
  if (!(await page.getByRole('region', { name: 'Dans mon frigo' }).isVisible())) await page.getByRole('button', { name: /^(Corriger|Ajouter un aliment|Voir la liste)$/ }).first().click();
  await expect(page.getByRole('region', { name: 'Dans mon frigo' })).toBeVisible();
}

for (const [name, answer] of [
  ['une photo illisible', { statut: 'illisible', message: 'La photo est trop sombre.', aliments: [] }],
  ['une réponse vide', { statut: 'ok', message: '', aliments: [] }],
  ['une clé refusée', { fail: { status: 401 } }],
  ['un crédit épuisé', { fail: { status: 402 } }],
  ['un refus de Claude', { raw: { stop_reason: 'refusal', content: [] } }],
  ['une réponse hors du schéma', { statut: 'ok', message: '', aliments: [{ nom: 'tomate', kcal: 20 }] }],
] as const) {
  test(`F4 F8 ${name} ne vide pas le frigo, ni sur le moment, ni une fois l’appli rouverte`, async ({ page }) => {
    await fakeClaude(page, () => answer);
    await openApp(page, { now, seed: myFridge, library: true });
    await tab(page, 'Recettes');
    const card = button(page, /^Scanner mon frigo/);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 3000 }).catch(() => null), card.click()]);
    if (chooser) await chooser.setFiles('doc/specs/v2/maquettes/images/frigo.jpg');
    else {
      const [again] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: /^(Photographier|Reprendre une photo)$/ }).first().click()]);
      await again.setFiles('doc/specs/v2/maquettes/images/frigo.jpg');
    }
    await expect(page.getByRole('region', { name: 'Mon frigo' })).toContainText(/trop sombre|Rien reconnu|Clé refusée|Crédit épuisé|Claude/);
    await page.waitForTimeout(500);
    await page.reload();
    await toFridgeList(page);
    await expect(fridgeList(page)).toHaveCount(4);
  });
}

// ------------------------------------------------------- Couleurs et noms, sur chaque écran du lot

/** Les fonds orange pleins hors du + flottant, les couleurs rouges qui ne sont pas les roses des jetons, et ce qui se touche sans se nommer. */
const palette = (page: Page) =>
  page.evaluate(() => {
    const ROSES = ['rgb(226, 141, 148)', 'rgb(204, 93, 105)', 'rgb(138, 47, 62)', 'rgb(242, 205, 206)'];
    const shown = [...document.querySelectorAll('#root *')].filter((el) => !el.closest('[inert]') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    const name = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent!.trim()).slice(0, 50) || el.tagName;
    const oranges = shown.filter((el) => {
      if (el.matches('main > button[aria-label=Ajouter]') || el.closest('main > button[aria-label=Ajouter]')) return false;
      const style = getComputedStyle(el);
      return style.backgroundColor === 'rgb(247, 163, 108)' && el.getClientRects().length > 0;
    });
    const reds = new Set<string>();
    for (const el of shown) {
      const style = getComputedStyle(el);
      for (const colour of [style.color, style.backgroundColor, style.fill, style.stroke, style.borderTopColor, style.borderBottomColor]) {
        const [r = 0, g = 0, b = 0, a = 1] = (colour.match(/[\d.]+/g) ?? []).map(Number);
        if (!/^rgb/.test(colour) || a < 0.2 || ROSES.some((rose) => rose.replace('rgb(', '').replace(')', '') === `${r}, ${g}, ${b}`)) continue;
        if (r > 140 && g < 0.55 * r && b < 0.55 * r && Math.abs(g - b) < 0.25 * r) reds.add(`${colour} : ${name(el)}`);
      }
    }
    const nameless: string[] = [];
    for (const el of shown.filter((el) => el.matches('button, a[href], input, textarea, select'))) {
      const box = el as HTMLInputElement;
      const said = el.getAttribute('aria-label') ?? el.getAttribute('aria-labelledby') ?? '';
      const text = said || el.textContent!.trim() || [...(box.labels ?? [])].map((label) => label.textContent!.trim()).join(' ');
      if (!text) nameless.push(el.outerHTML.slice(0, 120));
    }
    return { oranges: oranges.map(name), reds: [...reds], nameless, wide: document.documentElement.scrollWidth > innerWidth };
  });

test('partie 6 E3 E4 partie 16 sur dix-sept écrans du suivi : un orange au plus à côté du +, jamais de rouge, aucun bouton sans nom, rien qui déborde', async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const look = async (name: string) => {
    await page.waitForTimeout(350); // l'écran arrivé, ses couleurs posées
    const { oranges, reds, nameless, wide } = await palette(page);
    expect.soft({ oranges: oranges.slice(1), reds, nameless, wide }, `${name} : ${oranges.join(', ')}`).toEqual({ oranges: [], reds: [], nameless: [], wide: false });
    await page.screenshot({ path: `.captures/v2-suivi-${name}.png` });
  };
  await openApp(page, {
    ...{ now, library: true },
    seed: async (db) => {
      await myWeek(db);
      await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
      await weigh(db, addDays(TODAY, -40), 84.6);
      await applyProposal(db, { target: CUT, goal: 'cut', delta: -0.2, sport_mode: 'included', trace: { day: addDays(TODAY, -40), kg: 84.6, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false }, setupId: null }, CUT, addDays(TODAY, -40));
      await weigh(db, addDays(TODAY, -1), 79);
      await putInStock(db, ['Tomate', 'Œuf', 'Poivron', 'Beurre'].map((name) => inFridge(name, addDays(TODAY, -8))));
    },
  });
  await look('accueil');
  await loadLibrary(page);
  await button(page, 'Page suivante : Fibres, sucres et sel').click();
  await look('accueil-page-2');
  await button(page, /^Score du jour/).first().click();
  await look('score');
  await surface(page).catch(() => {});
  await page.reload();
  await tab(page, 'Recettes');
  await look('recettes');
  await button(page, 'Filtres').click();
  await look('filtres');
  await page.getByRole('switch', { name: 'Low FODMAP strict' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Riche en fibres', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Poisson', exact: true }).click();
  await look('filtres-zero');
  await page.getByRole('dialog').getByRole('button', { name: 'Poisson', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Riche en fibres', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Voir \d+ recettes?$/ }).click();
  await look('resultats');
  await surface(page);
  await page.goBack().catch(() => {});
  await tab(page, 'Recettes');
  await button(page, /^Scanner mon frigo/).click();
  await look('frigo');
  const list = page.getByRole('button', { name: /^(Corriger|Ajouter un aliment)$/ }).first();
  if (await list.isVisible()) await list.click();
  await look('frigo-liste');
  await button(page, 'Fermer la recherche').click({ timeout: 1000 }).catch(() => {});
  await look('frigo-liste-2');
  await button(page, 'Voir les recettes possibles').click();
  await look('frigo-recettes');
  await surface(page);
  await page.reload();
  await tab(page, 'Analyse');
  await look('assiette');
  await button(page, /repères? sur 9/).click();
  await look('reperes');
  await page.goBack();
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
  await look('corps');
  await button(page, 'Peser').click();
  await look('peser');
  await button(page, 'Fermer').click();
  await button(page, /^Variations/).click();
  await look('pesees');
  await page.goBack();
  await tab(page, 'Réglages');
  await look('reglages');
});

// ------------------------------------------------------- Les filtres disent vrai

/** Les cartes d'une liste de recettes, une fois arrivées. */
const cards = (page: Page) => page.getByRole('region', { name: 'Recettes' }).getByRole('listitem').getByRole('button', { name: /kilocalories|calories inconnues/ });

test('R20 R17 R12 chaque filtre, seul ou à deux : le bouton annonce ce que les résultats montrent, mes recettes comprises', async ({ page }) => {
  test.setTimeout(140_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, {
    now: `${TODAY}T18:10`, library: true,
    seed: async (db) => {
      await saveTargets(db, CUT, '2026-12-01');
      // Il reste 561 kcal.
      await addFood(db, await createEntry(db, { day: TODAY, time: '12:30' }), await plain(db), g(1400));
      await putInStock(db, ['Tomate', 'Œuf', 'Poivron', 'Beurre', 'Pomme de terre', 'Lait'].map((name) => inFridge(name, TODAY)));
      // Une des miennes : 300 g de poisson et de riz, sans genre ni minutes.
      const [cod, rice] = await Promise.all(['25997', '9104'].map(async (code) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))!.id));
      const recipe = await createRecipe(db, { name: 'Cabillaud au riz' });
      await addRecipeFood(db, recipe, cod!, g(150));
      await addRecipeFood(db, recipe, rice!, g(150));
    },
  });
  await loadLibrary(page);
  await tab(page, 'Recettes');
  const sheet = page.getByRole('dialog', { name: 'Filtres' });
  const press = async (name: string) => {
    if (/min$/.test(name)) return sheet.getByRole('radio', { name }).check({ force: true });
    const control = sheet.getByRole('switch', { name }).or(sheet.getByRole('button', { name, exact: true }));
    await control.click();
  };
  const lies: string[] = [];
  const wanted = [
    ['Protéiné'], ['Méditerranéen'], ['Léger'], ['Végétarien'], ['Poisson'], ['Riche en fibres'], ['15 min'], ['25 min'], ['40 min'], ["Tient dans ce qu'il me reste"], ['De saison'],
    ['Faisable avec mon frigo'], ['Low FODMAP strict'], ['Low FODMAP strict', '40 min'], ['Low FODMAP strict', 'Protéiné'], ['Low FODMAP strict', 'Faisable avec mon frigo'],
    ['Low FODMAP strict', "Tient dans ce qu'il me reste"], ['Poisson', 'De saison'], ['Léger', 'Végétarien'], ['Riche en fibres', '40 min'],
  ];
  for (const some of wanted) {
    await page.getByRole('main').getByRole('button', { name: /^Filtres/ }).click();
    await expect(sheet).toBeVisible();
    const clear = sheet.getByRole('button', { name: 'Tout effacer' });
    if (await clear.isVisible()) await clear.click();
    for (const one of some) await press(one);
    const see = sheet.getByRole('button', { name: /^Voir \d+ recettes?$/ });
    let promised = Number((await see.innerText()).replace(/\D/g, ''));
    if (!promised) {
      const without = sheet.getByRole('button', { name: /^Sans “.+”\s: \d+ recettes?$/ });
      if (!(await without.isVisible())) { lies.push(`${some.join(' + ')} : zéro, sans proposer d'enlever un filtre`); await page.goBack(); continue; }
      promised = Number((await without.innerText()).match(/: (\d+) recettes?$/)![1]);
      await without.click();
      await expect.soft(see, `${some.join(' + ')}, sans celui qui bloque`).toHaveText(new RegExp(`^Voir ${promised} recettes?$`));
    }
    await see.click();
    await expect(sheet).toHaveCount(0);
    const list = page.getByRole('region', { name: 'Recettes' });
    await expect(list.getByRole('status').first()).toBeVisible();
    const [said, shown] = [Number((await list.getByRole('status').first().innerText()).replace(/\D/g, '')), await cards(page).count()];
    if (said !== promised || shown !== promised) lies.push(`${some.join(' + ')} : promis ${promised}, dit ${said}, montré ${shown}`);
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Selon ton envie' })).toBeVisible();
  }
  expect(lies).toEqual([]);
});

// ------------------------------------------------------- Low FODMAP strict : ni ail, ni oignon

const ALLIUM = /\b(ail|aulx|a[iï]oli|oignons?|[ée]chalotes?|poireaux?|ciboule|c[ée]bettes?|garlic\w*|onions?|shallots?|leeks?|scallions?)\b/i;

test('R16 R17 sur les 730 vraies recettes : ce qui se dit « Low FODMAP », tel quel ou adapté, n’a ni ail, ni oignon, ni échalote, ni poireau, dans ses aliments ni dans ses étapes', async () => {
  test.skip(!existsSync('.cache/mealdb/a.json'), 'les réponses de TheMealDB ne sont que sur le PC : npm run recettes');
  const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;
  const db = openNode('public/ciqual.sqlite');
  const foods = new Map((await db.all<RecipeFood & { code: string }>('SELECT * FROM food')).map((food) => [food.code, food]));
  await db.close();
  let counted = 0;
  const bad: string[] = [];
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    for (const one of readMeals(JSON.parse(readFileSync(`.cache/mealdb/${letter}.json`, 'utf8')))) {
      const { recipe } = buildRecipe(one, tables, foods);
      if (!recipe) continue;
      counted++;
      const { check, adapted } = classify(recipe.ref, recipe, { tables, foods, month: 12, choices: {} });
      if (!check!.ok && !adapted) continue;
      const lines = check!.ok ? recipe.lines : adapted!.version.dish.lines;
      const inside = lines.flatMap(({ name, ingredient }) => [name, ingredient?.key ?? '']).filter((name) => ALLIUM.test(name.replace(/sans ail ni oignon/, '')));
      // Un oignon que la liste d'ingrédients oublie et que les étapes demandent : rien ne le retire, rien ne le dit.
      const listed = one.ingredients.map(({ key }) => key).join(' ');
      const asked = ['garlic', 'onion', 'shallot', 'leek', 'scallion'].filter((word) => new RegExp(`\\b${word}`, 'i').test(one.steps) && !(word === 'scallion' ? /scallion|spring onion/ : new RegExp(word)).test(listed));
      if (inside.length || asked.length) bad.push(`${recipe.ref} ${recipe.title}, ${check!.ok ? 'telle quelle' : 'adaptée'} : ${[...inside, ...asked].join(', ')}`);
    }
  }
  expect(counted).toBe(730);
  expect(bad).toEqual([]);
});

// ------------------------------------------------------- Rien ne se perd

test('S25 C10 S1 un poids tapé dans l’estimation devient la pesée du jour sans en effacer la masse grasse, ni l’objectif', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, CUT, '2026-12-01');
      await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
      await weigh(db, addDays(TODAY, -7), 81, 19.4);
      await weigh(db, TODAY, 80, 18.7);
      await setGoalFat(db, 15);
      await chooseGoal(db, 'body_fat');
    },
  });
  await page.getByRole('main').getByRole('button', { name: /^1.961 − 0$/ }).click();
  await button(page, 'Estimer mes calories').click();
  await page.getByRole('textbox', { name: 'Poids', exact: true }).fill('80,6');
  await button(page, 'Utiliser').click();
  await surface(page);
  await tab(page, 'Analyse');
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
  const main = page.getByRole('main');
  await expect(page.getByRole('radio', { name: 'Masse grasse', exact: true })).toBeChecked();
  await expect(main).toContainText(/18,7\s%Aujourd'hui/);
  await expect(main.getByRole('button', { name: /^Visé : 15\s%$/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Poids', exact: true }).check({ force: true });
  await expect(main).toContainText(/80,6\skgAujourd'hui/);
  await expect(page.getByRole('table', { name: 'Poids' }).getByRole('row'), 'deux pesées').toHaveCount(3);
});

test('S16 la période revient à sept jours quand on quitte l’onglet', async ({ page }) => {
  await openApp(page, { now, seed: myWeek });
  await tab(page, 'Analyse');
  const period = button(page, /^Période/);
  await expect(period).toHaveText('18 au 24 décembre');
  await period.click();
  await page.getByRole('dialog', { name: 'Période' }).getByRole('button', { name: /^30/ }).click();
  await expect(period).toHaveText('25 novembre au 24 décembre');
  await tab(page, 'Accueil');
  await tab(page, 'Analyse');
  await expect(period).toHaveText('18 au 24 décembre');
});

test('D15 D12 « Vider les images » efface les images vues, jamais les photos de repas, et l’écran garde ses dessins', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, {
    now, library: true, photos: { 'plat.jpg': PIXEL },
    seed: async (db) => {
      await saveTargets(db, CUT, '2026-12-01');
      const tomato = (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = '20385'"))!.id;
      await addFood(db, await createEntry(db, { day: TODAY, time: '08:00', name: 'Assiette en photo', photo_file: 'plat.jpg' }), tomato, g(120));
      await addFood(db, await createEntry(db, { day: TODAY, time: '08:20', name: 'Tomates' }), tomato, g(120));
    },
  });
  await page.route(/^https:\/\/www\.themealdb\.com\/images\//, (route) => route.fulfill({ body: PIXEL, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }));
  await page.reload();
  await expect(button(page, /^Tomates, /).locator('img')).toHaveCount(1);
  await tab(page, 'Réglages'); // pas garanti : « Stockage » s'ouvre seul (D9)
  await expect(page.getByText(/^Images vues\s: 1\sKo, gardées pour les revoir sans réseau\.$/)).toBeVisible();
  await button(page, 'Vider les images').click();
  await expect(page.getByText('Aucune image gardée.')).toBeVisible();
  await page.route(/^https:\/\/www\.themealdb\.com\/images\//, (route) => route.abort());
  await page.reload();
  await expect(button(page, /^Assiette en photo, /).locator('img')).toHaveCount(1);
  expect(await button(page, /^Assiette en photo, /).locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await expect(button(page, /^Tomates, /).locator('img')).toHaveCount(0);
  await expect(button(page, /^Tomates, /)).toContainText('🍅');
});

// ------------------------------------------------------- Le premier jour, sans réseau

test.describe('sans réseau, le premier jour', () => {
  test.use({ serviceWorkers: 'allow' });
  test.skip(({ browserName }) => browserName === 'webkit', 'une page tenue par un service worker y échappe à page.route');

  test('règle 6 R8 F8 S18 D16 installée, puis plus de réseau : chaque onglet s’ouvre, dit ce qui manque, et on note quand même', async ({ page, context }) => {
    test.slow();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipWelcome(context);
    await serveLibrary(page, false);
    await context.route(/openfoodfacts|anthropic/, (route) => route.abort());
    await context.route('**/produits_fr.sqlite*', (route) => route.abort());
    const site = await publish();
    await page.goto(site.url);
    await page.evaluate(async () => void (await navigator.serviceWorker.ready));
    await plus(page).waitFor();
    site.cut();
    await context.setOffline(true);
    await page.reload();

    await plus(page).click();
    await search(page).fill('moussaka');
    await expect(page.getByRole('dialog').getByRole('button', { name: /^Moussaka/ }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aliment par aliment' })).toHaveCount(0);
    await search(page).fill('banane');
    await page.getByRole('button', { name: /^Ajouter Banane/ }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Terminé', exact: true }).click();
    await expect(page.getByRole('main').getByRole('button', { name: /^Banane.*, \d\d:\d\d, / })).toBeVisible();

    await tab(page, 'Recettes');
    await expect(page.getByText('Les recettes se chargent une fois, avec du réseau.')).toBeVisible();
    await expect(button(page, 'Réessayer')).toBeVisible();
    await expect(button(page, 'Créer une recette')).toBeVisible();
    await page.screenshot({ path: '.captures/v2-suivi-premier-recettes.png' });
    await button(page, 'Réessayer').click();
    await expect(page.getByText('Les recettes se chargent une fois, avec du réseau.')).toBeVisible();

    await button(page, /^Scanner mon frigo/).click();
    await expect(page.getByText('Sans Claude, compose ta liste.')).toBeVisible();
    await button(page, 'Ajouter un aliment').click();
    await page.getByLabel('Chercher un aliment').fill('tomate');
    await page.getByRole('button', { name: /^Tomate/ }).first().click();
    await expect(fridgeList(page)).toHaveCount(1);
    await expect(page.getByRole('region', { name: 'Toujours dans mes placards' }).getByRole('button', { name: /^Retirer/ }).first()).toBeVisible();
    await button(page, 'Fermer la recherche').click();
    await button(page, 'Voir les recettes possibles').click();
    await expect(page.getByRole('region', { name: 'Avec mon frigo' }).getByText('Les recettes se chargent une fois, avec du réseau.')).toBeVisible();
    await page.screenshot({ path: '.captures/v2-suivi-premier-frigo.png' });
    await surface(page);

    await tab(page, 'Analyse');
    await expect(page.getByRole('region', { name: 'Ton style' }).getByRole('heading')).toHaveText('Encore 4 jours complets pour voir ton style.');
    await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
    await button(page, 'Peser').click();
    await page.keyboard.type('80');
    await button(page, 'Enregistrer').click();
    await expect(page.getByRole('main').getByText(/^80\s*kg$/).first()).toBeVisible();
    await tab(page, 'Réglages');
    await expect(button(page, 'Exporter')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('main').getByRole('button', { name: /^Banane.*, \d\d:\d\d, / }), 'tout est gardé').toBeVisible();
    expect(errors).toEqual([]);
  });
});


/** Des plats préparés de Ciqual, un par recette à moi, comme « Enregistrer comme recette » les laisse. */
const READY_MEALS = ['Pizza au speck ou jambon cru, préemballée', 'Salade grecque, avec sauce, préemballée', 'Couscous à la viande ou au poulet, allégé en matière grasse, préemballé'];

test('R16 R23 une de mes recettes faite d’une pizza, d’un couscous ou d’une salade grecque du commerce ne se dit pas « Low FODMAP », et « strict » ne la montre pas', async ({ page }) => {
  await openApp(page, {
    now: `${TODAY}T18:10`, library: true,
    seed: async (db) => {
      await saveTargets(db, CUT, '2026-12-01');
      for (const name of READY_MEALS) {
        const food = (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND name LIKE ? || '%'", [name]))!;
        await addRecipeFood(db, await createRecipe(db, { name: name.split(/,| ou /)[0]! }), food.id, g(300));
      }
    },
  });
  await loadLibrary(page);
  await tab(page, 'Recettes');
  await page.getByRole('main').getByRole('button', { name: /^Filtres/ }).click();
  await page.getByRole('switch', { name: 'Low FODMAP strict' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Voir \d+ recettes?$/ }).click();
  await expect(cards(page).first()).toBeVisible();
  const names = (await cards(page).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!))).map(flat);
  expect(names.filter((name) => /^(Pizza|Salade grecque, |Couscous)/.test(name))).toEqual([]);
});

test('J32 J19 E5 sur un écran de 320 px, « au plus » et « au moins » ne se posent pas sur les blocs de la jauge', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, CUT, '2026-12-01');
      const unknown = await createFood(db, { name: 'Reste sans étiquette', basis: 'g', kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null, unit: null });
      const entry = await createEntry(db, { day: TODAY, time: '08:00' });
      await addFood(db, entry, await plain(db), g(1400));
      await addFood(db, entry, unknown, g(100));
    },
  });
  const word = page.getByRole('main').getByText('au plus', { exact: true }).first();
  for (const width of [390, 375, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(word).toBeVisible();
    await page.waitForTimeout(200);
    const on = await word.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const text = range.getBoundingClientRect();
      const blocks = [...document.querySelector('svg[data-blocks]')!.querySelectorAll('path')].map((path) => path.getBoundingClientRect());
      return Math.max(...blocks.map((block) => (Math.min(text.right, block.right) - Math.max(text.left, block.left) > 1 ? Math.min(text.bottom, block.bottom) - Math.max(text.top, block.top) : 0)));
    });
    expect.soft(on, `${width} px : pixels du mot sur un bloc`).toBeLessThanOrEqual(2);
  }
});

test('R20 R17 « Low FODMAP strict » vaut aussi dans la feuille d’ajout : une recette à l’ail ou à l’oignon ne s’y propose pas sans le dire', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T18:10`, library: true, seed: (db) => writeState(db, 'fodmap.strict', true) });
  await loadLibrary(page);
  await plus(page).click();
  const silent: string[] = [];
  for (const [query, title] of [['ratatouille', 'Ratatouille'], ['shakshouka', 'Shakshouka végétarienne'], ['soupe crémeuse', 'Soupe crémeuse à la tomate']] as const) {
    await search(page).fill(query);
    await page.waitForTimeout(400);
    const card = byRecipe(page).getByRole('listitem').filter({ hasText: title });
    if ((await card.count()) && !/FODMAP|\bail\b|oignon/i.test(await card.innerText())) silent.push(title);
  }
  expect(silent).toEqual([]);
});

test('S25 S13 « Ajouter une pesée » à une date déjà pesée montre sa masse grasse et la garde', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
      await weigh(db, addDays(TODAY, -8), 81, 19.4);
      await weigh(db, addDays(TODAY, -1), 80);
    },
  });
  await tab(page, 'Analyse');
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
  await button(page, /^(Choisir un poids visé|Poids visé|Visé)/).first().click();
  const sheet = page.getByRole('region', { name: 'Pesées' });
  await sheet.getByRole('button', { name: 'Ajouter une pesée', exact: true }).click();
  await sheet.getByRole('button', { name: /^Date, / }).click();
  await button(page, /jeudi 17 décembre/i).last().click();
  await expect(sheet.getByRole('dialog').getByRole('textbox', { name: 'Masse grasse' })).toHaveValue('19,4');
  await sheet.getByRole('dialog').getByRole('textbox', { name: /^Poids/ }).fill('80,8');
  await button(page, 'Enregistrer').click();
  await expect(sheet.getByRole('button', { name: /^Jeudi 17 décembre/ })).toHaveText(/80,8\s*kg.*19,4\s*% de masse grasse/);
});

/** Cinq jours de la V1, notés sur sa table Ciqual, qui ne connaissait pas encore les familles : code, grammes. */
const OLD_PLATES = ['7110 60, 17270 5, 13034 150 | 26230 130, 9341 150, 20030 200, 17270 10 | 20587 150, 20353 100, 17270 10', '7110 60, 13034 150 | 36018 120, 9103 150, 20385 200, 17270 10 | 22000 110, 20027 200, 7110 50'];
async function oldCiqual(db: Db): Promise<void> {
  const file = openNode('public/ciqual.sqlite');
  const foods = await file.all<Record<string, string | number | null>>('SELECT code, name, food_group, food_subgroup, kcal, protein, carbs, fat, fiber, sugars, salt FROM food');
  await file.close();
  await db.batch("INSERT INTO food (source, source_code, name, food_group, food_subgroup, kcal, protein, carbs, fat, fiber, sugars, salt) VALUES ('ciqual', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", foods.map((food) => Object.values(food)));
  await db.run("INSERT INTO app_state (key, value) VALUES ('ciqual.version', '\"celle de la V1\"')");
  await db.run("INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES ('Mes cibles', 1961, 192, 136, 72)");
  await db.run("INSERT INTO target_period (from_day, setup_id, setup_name, kcal, protein, carbs, fat) VALUES ('2026-12-01', 1, 'Mes cibles', 1961, 192, 136, 72)");
  for (let back = 5; back >= 1; back--)
    for (const [n, plate] of OLD_PLATES[back % 2]!.split(' | ').entries()) {
      const { lastId } = await db.run('INSERT INTO entry (day, time, meal) VALUES (?, ?, ?)', [addDays(TODAY, -back), ['08:00', '16:30', '19:30'][n]!, ['breakfast', 'snack', 'dinner'][n]!]);
      for (const [position, item] of plate.split(', ').entries()) {
        const [code, grams] = item.split(' ');
        await db.run(
          "INSERT INTO entry_line (entry_id, position, food_id, name, quantity, kcal, protein, carbs, fat, fiber, sugars, salt) SELECT ?, ?, id, name, ?, kcal, protein, carbs, fat, fiber, sugars, salt FROM food WHERE source_code = ?",
          [lastId, position, Number(grams), code!],
        );
      }
    }
}

test('S17 S18 A7 D14 une sauvegarde de la première version, notée sur sa table d’aliments : l’analyse connaît les familles dès l’import, sans relancer l’appli', async ({ page }) => {
  const file = await baseFile(oldCiqual, []);
  await openApp(page, { now, seed: async () => {} });
  await importFile(page, file);
  await tab(page, 'Analyse');
  const title = page.getByRole('region', { name: 'Ton style' }).getByRole('heading');
  await expect(title).toHaveText('Méditerranéen, léger');
});

/** La table d'aliments met deux secondes et demie à venir : un iPhone la recopie moins vite qu'un PC. */
const slowTable = (page: Page) =>
  page.route('**/ciqual.sqlite*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    return route.fallback();
  });

test('S18 A7 mise à jour depuis la première version, Analyse ouverte pendant que la table d’aliments se recopie : l’écran se corrige seul', async ({ page }) => {
  test.slow();
  const bytes = await baseFile(oldCiqual, []);
  await slowTable(page);
  await openWith(page, bytes);
  await tab(page, 'Analyse');
  await expect(page.getByRole('region', { name: 'Ton style' }).getByRole('heading')).toHaveText('Méditerranéen, léger', { timeout: 10_000 });
});

test('J24 un jour à venir n’a pas d’anneau, même avec un repas copié d’avance', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, CUT, '2026-12-01');
      await addFood(db, await createEntry(db, { day: addDays(TODAY, 1), time: '12:30' }), await plain(db), g(1961));
    },
  });
  const tomorrow = page.getByRole('main').getByRole('button', { name: /^samedi 26 décembre/i }).first();
  await expect(tomorrow).toBeVisible();
  await expect(tomorrow.locator('svg')).toHaveCount(0);
});

test('R15 A7 D16 mise à jour depuis la première version, Recettes ouverte pendant que la table d’aliments se recopie : « Poisson » et « Végétarien » trouvent leurs recettes, sans relancer l’appli', async ({ page }) => {
  test.slow();
  const bytes = await baseFile(oldCiqual, []);
  await slowTable(page);
  await openWith(page, bytes, now, true);
  await tab(page, 'Recettes');
  await expect(page.getByRole('heading', { name: 'Selon ton envie' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: /^Filtres/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Filtres' });
  // Des seize : trois saumons et un thon ; neuf sans viande, ni poisson, ni bouillon d'animal. Sans leurs familles, aucune.
  for (const [name, count] of [['Poisson', 4], ['Végétarien', 9]] as const) {
    await sheet.getByRole('button', { name, exact: true }).click();
    await expect.soft(sheet.getByRole('button', { name: /^Voir \d+ recettes?$/ }), name).toHaveText(`Voir ${count} recettes`, { timeout: 8_000 });
    await sheet.getByRole('button', { name, exact: true }).click();
  }
});
