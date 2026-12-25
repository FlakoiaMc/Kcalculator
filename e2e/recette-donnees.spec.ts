/** Recette, parties 14 à 16 : la sauvegarde complète, les saisies interrompues, tout écran sans réseau. */
import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { writeState } from '../src/db/state.ts';
import type { Db } from '../src/db/db.ts';
import { createFood, setUserUnit } from '../src/db/foods.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { openNode } from '../src/db/node.ts';
import { addPending, correctFood } from '../src/db/products.ts';
import { addRecipeFood, createRecipe, setFavorite, setRecipe } from '../src/db/recipes.ts';
import { duplicateSetup, renameSetup } from '../src/db/setups.ts';
import { addFood, openApp } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { month, plate, TODAY } from './decor.ts';

/** Open Food Facts en panne : la ligne en attente du décor le rappelle, sans rien prouver ici. */
const noOff = (page: Page) => page.route(/openfoodfacts\.org/, (route) => route.abort());
const now = `${TODAY}T12:40`;
const KEY = 'sk-ant-essai-secret';
/** Une image d'un point : assez pour demander l'analyse d'une photo. */
const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
/** Le + flottant. */
const plus = (page: Page) => page.locator('button[aria-label="Ajouter"]');
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });

/** De tout : le mois du décor, et une ligne au moins dans chaque table. */
export async function everything(db: Db): Promise<void> {
  await month(db);
  const own = await createFood(db, {
    ...{ name: 'Granola maison', basis: 'g', kcal: 450, protein: 10, carbs: 60, fat: 18, fiber: null, sugars: null, salt: null },
    unit: { label: 'poignée', amount: 40 },
  });
  const rice = (await db.get<{ id: number }>("SELECT id FROM food WHERE name LIKE 'Riz blanc, cuit%' LIMIT 1"))!.id;
  await correctFood(db, rice, { kcal: 151 });
  await setUserUnit(db, rice, { label: 'louche', amount: 90 });
  await setFavorite(db, { foodId: own }, true);
  const recipe = await createRecipe(db, { name: 'Chili du dimanche' });
  await addRecipeFood(db, recipe, rice, { quantity: 400, unit_label: 'g', unit_amount: 1 });
  await addRecipeFood(db, recipe, own, { quantity: 2, unit_label: 'poignée', unit_amount: 40 });
  await setRecipe(db, recipe, { yield_portions: 4, cooked_weight: 1200 });
  await setFavorite(db, { recipeId: recipe }, true);
  const [{ id } = { id: 0 }] = await db.all<{ id: number }>('SELECT id FROM setup');
  await renameSetup(db, await duplicateSetup(db, id), 'Prise douce');
  const entry = await createEntry(db, { day: TODAY, time: '12:00', name: '' });
  await addLine(db, entry, own, { quantity: 1, unit_label: 'poignée', unit_amount: 40 });
  await addPending(db, entry, '3017620422003');
  await db.run("INSERT INTO food_match (name_key, state, brand, food_id) VALUES ('riz', 'cuit', '', ?)", [rice]);
  await db.run(
    "INSERT INTO analysis (entry_id, kind, input_text, state, attempts, model, contract_version, response) VALUES (?, 'text', 'du granola', 'done', 1, 'm', 1, '{}')",
    [entry],
  );
  await writeState(db, 'goalWeight.essai', 75);
  // Ce que notait une version d'avant : plus rien ne s'en sert, tout s'importe quand même.
  await db.run("INSERT INTO water (day, ml) VALUES ('2026-12-23', 1250)");
  await db.run("INSERT INTO workout (day, time, name, minutes, net_kcal) VALUES ('2026-12-23', '18:10', 'Course à pied', 40, 425)");
  await writeState(db, 'body.photos', [{ day: '2026-10-01', file: 'ancien-iphone.jpg' }]);
}

async function dump(bytes: Buffer, path: string) {
  const { writeFile } = await import('node:fs/promises');
  await writeFile(path, bytes);
  const db = openNode(path);
  const tables = await db.all<{ name: string }>("SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'food_%fts%' ORDER BY name");
  const all: Record<string, unknown[]> = {};
  for (const { name } of tables) {
    const rows = await db.all<Record<string, unknown>>(`SELECT * FROM "${name}"`);
    all[name] = rows
      .filter(({ key }) => name !== 'app_state' || !/^(export|draft)\./.test(String(key)))
      .map(({ updated_at, ...row }) => JSON.stringify(name === 'app_state' ? row : { ...row, updated_at }))
      .sort();
  }
  await db.close();
  return all;
}

async function exported(page: Page): Promise<Buffer> {
  await tab(page, 'Réglages');
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Exporter').click()]);
  return readFile((await download.path())!);
}

async function kill(page: Page) {
  await page.waitForTimeout(400); // la dernière frappe s'écrit
  await page.reload();
  await page.locator('nav').waitFor({ state: 'attached' });
  await page.waitForTimeout(600);
}
const seen = (page: Page) =>
  page.evaluate(() => [...document.querySelectorAll('[role=dialog],section[aria-label]')].filter((x) => !x.closest('[inert]')).map((x) => x.getAttribute('aria-label')).join(' > '));

test('D6 D7 une base qui contient de tout passe d’un iPhone à l’autre sans rien perdre, sans clé ni photo', async ({ browser }, info) => {
  test.setTimeout(90_000);
  const options = { baseURL: info.project.use.baseURL!, viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', serviceWorkers: 'block' as const };
  const old = await (await browser.newContext(options)).newPage();
  await old.addInitScript((key) => localStorage.setItem('kcal.key', key), KEY);
  await old.route('https://api.anthropic.com/**', (route) => route.abort());
  await noOff(old);
  await openApp(old, { now, seed: everything });
  await plate(old);
  const file = await exported(old);
  const before = await dump(file, info.outputPath('avant.db'));
  for (const table of ['entry', 'entry_line', 'recipe', 'recipe_line', 'setup', 'target_period', 'weighing', 'workout', 'water', 'food_correction', 'food_match', 'analysis'])
    expect(before[table]!.length, table).toBeGreaterThan(0);
  expect(file.includes(KEY)).toBe(false);
  expect(file.includes(Buffer.from([0xff, 0xd8, 0xff]))).toBe(false);

  const fresh = await (await browser.newContext(options)).newPage();
  await noOff(fresh);
  await openApp(fresh, {
    now,
    seed: async () => {},
  });
  await tab(fresh, 'Réglages');
  const picking = fresh.waitForEvent('filechooser');
  await button(fresh, 'Importer').click();
  await (await picking).setFiles({ name: 'kcalculator-2026-12-24.db', mimeType: 'application/octet-stream', buffer: file });
  await button(fresh, 'Remplacer').click();
  await expect(fresh.getByText(/entrées importées/)).toBeVisible();
  await fresh.waitForTimeout(1500);
  const after = await dump(await exported(fresh), info.outputPath('apres.db'));
  for (const table of Object.keys(before)) expect(after[table], table).toEqual(before[table]);
  for (const page of [old, fresh]) await tab(page, 'Accueil');
  // Sans sa photo, restée sur l'ancien iPhone, le repas montre ses aliments en dessins : seule différence permise.
  const text = async (page: Page) => (await page.getByRole('main').innerText()).replace(/\p{Extended_Pictographic}\n/gu, '');
  expect(await text(fresh)).toBe(await text(old));
  await old.context().close();
  await fresh.context().close();
});

const stored = (page: Page) =>
  page.evaluate(async () => {
    const opening = indexedDB.open('kcalculator-photos', 1);
    await new Promise((done) => (opening.onsuccess = done));
    const asking = opening.result.transaction('photos').objectStore('photos').getAllKeys();
    await new Promise((done) => (asking.onsuccess = done));
    opening.result.close();
    return asking.result as string[];
  });

test('D13 D7 D12 base disparue, sauvegarde importée : la photo d’un repas reste, celles de progression s’effacent', async ({ page }) => {
  await noOff(page);
  await openApp(page, { now, seed: everything });
  await plate(page); // range aussi une image de repas
  await page.evaluate(async () => {
    const opening = indexedDB.open('kcalculator-photos', 1);
    await new Promise((done) => (opening.onsuccess = done));
    const writing = opening.result.transaction('photos', 'readwrite');
    writing.objectStore('photos').put(new Uint8Array([255, 216, 255]).buffer, 'ancien-iphone.jpg');
    await new Promise((done) => (writing.oncomplete = done));
    opening.result.close();
  });
  const file = await exported(page);
  await page.reload();
  await plus(page).waitFor();
  await page.waitForTimeout(1000);
  expect(await stored(page), 'plus citée, effacée au lancement').toEqual(['plat.jpg']);

  await page.route('**/vide.html', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('./vide.html');
  await page.evaluate(() => new Promise((done) => (indexedDB.deleteDatabase('kcalculator').onsuccess = done)));
  await page.goto('./');
  const picking = page.waitForEvent('filechooser');
  await button(page, 'Importer une sauvegarde').click();
  await (await picking).setFiles({ name: 'a.db', mimeType: 'application/octet-stream', buffer: file });
  await plus(page).waitFor();
  await page.waitForTimeout(1500);
  expect(await stored(page)).toEqual(['plat.jpg']);
});

test('D4 une phrase de correction interrompue : la feuille se rouvre avec elle', async ({ page }) => {
  await fakeClaude(page, () => meal({ nom: 'riz blanc cuit', grammes: 150 }));
  await openApp(page, { now });
  await plus(page).click();
  await search(page).fill('150 g de riz blanc cuit');
  await button(page, /^Détailler avec l.IA/).click();
  await page.getByRole('main').getByRole('button', { name: /riz/i }).first().click();
  await button(page, "C'est bon").waitFor();
  await button(page, 'Corriger').click();
  await page.getByRole('dialog').getByRole('textbox').fill('C’était de la semoule');
  await kill(page);
  await expect.soft(page.getByRole('dialog').getByRole('textbox')).toHaveValue('C’était de la semoule');
});

test('D4 une correction interrompue puis laissée ne rouvre pas l’entrée à chaque lancement', async ({ page }) => {
  await fakeClaude(page, () => meal({ nom: 'riz blanc cuit', grammes: 150 }));
  await openApp(page, { now });
  await plus(page).click();
  await search(page).fill('150 g de riz blanc cuit');
  await button(page, /^Détailler avec l.IA/).click();
  await page.getByRole('main').getByRole('button', { name: /riz/i }).first().click();
  await button(page, 'Corriger').click();
  await page.getByRole('dialog').getByRole('textbox').fill('C’était de la semoule');
  await kill(page);
  await button(page, 'Fermer').click(); // la feuille rouverte, laissée exprès
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(plus(page)).toBeVisible();
  await kill(page);
  expect.soft(await seen(page)).toBe('');
  if (await page.getByRole('button', { name: 'Retour' }).isVisible()) await page.getByRole('button', { name: 'Retour' }).click();
  await plus(page).click();
  await search(page).fill('tomate');
  await kill(page);
  await expect.soft(search(page)).toBeVisible();
  await expect.soft(search(page)).toHaveValue('tomate');
});

test('D4 J5 après une correction interrompue, le repas suivant ne rejoint pas celui d’avant', async ({ page }) => {
  await fakeClaude(page, () => meal({ nom: 'riz blanc cuit', grammes: 150 }));
  await openApp(page, { now });
  await plus(page).click();
  await search(page).fill('150 g de riz blanc cuit');
  await button(page, /^Détailler avec l.IA/).click();
  await page.getByRole('main').getByRole('button', { name: /riz/i }).first().click();
  await button(page, 'Corriger').click();
  await page.getByRole('dialog').getByRole('textbox').fill('C’était de la semoule');
  await kill(page);
  await button(page, 'Fermer').click(); // la feuille rouverte, laissée exprès
  await page.getByRole('button', { name: 'Retour' }).click();
  // Un second repas, fini par « Terminé ».
  await addFood(page, 'riz blanc', 'Riz blanc, cuit, sans sel ajouté');
  await button(page, 'Terminé').click();
  await expect(plus(page)).toBeVisible();
  // Quatre heures plus tard, l'appli rouverte.
  await page.clock.setFixedTime(new Date(`${TODAY}T16:40`));
  await kill(page);
  expect.soft(await seen(page)).toBe('');
  if (!(await search(page).isVisible())) await plus(page).click();
  await search(page).fill('banane');
  await page.getByRole('dialog').getByRole('button', { name: /^Ajouter Banane/ }).first().click();
  await page.waitForTimeout(500);
  await button(page, 'Terminé').click();
  await page.waitForTimeout(600);
  const cards = await page.getByRole('main').getByRole('button', { name: /, \d\d:\d\d, / }).evaluateAll((all) => all.map((x) => x.getAttribute('aria-label')));
  expect(cards).toHaveLength(3);
});

test('D4 chaque saisie interrompue se retrouve', async ({ page }) => {
  test.setTimeout(90_000);
  await noOff(page);
  await openApp(page, { now, seed: everything });
  const home = async () => {
    for (let i = 0; i < 6 && (await seen(page)); i++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
  };
  // Une recherche
  await plus(page).click();
  await search(page).fill('quinoua');
  await kill(page);
  await expect.soft(search(page)).toHaveValue('quinoua');
  // Une fiche, par-dessus
  await button(page, /^Créer « ?.?quinoua|^Créer “quinoua”/).click();
  await page.getByLabel('Calories', { exact: true }).fill('368');
  await kill(page);
  await expect.soft(page.getByLabel('Calories', { exact: true })).toHaveValue('368');
  await expect.soft(page.getByLabel('Nom', { exact: true })).toHaveValue('quinoua');
  await home();
  // Une recette à la portion
  await plus(page).click();
  await search(page).fill('chili du');
  await page.getByRole('dialog').getByRole('button', { name: /^Chili du dimanche/ }).first().click();
  await page.getByRole('textbox', { name: 'Portions' }).fill('2,5');
  await kill(page);
  await expect.soft(page.getByRole('textbox', { name: 'Portions' }), 'une recette à la portion').toHaveValue('2,5', { timeout: 1000 });
  await home();
  // Cibles
  await tab(page, 'Réglages');
  await page.getByRole('button', { name: /^Cibles/ }).click();
  await page.getByLabel('Protéines', { exact: true }).fill('150');
  await kill(page);
  await expect.soft(page.getByLabel('Protéines', { exact: true })).toHaveValue('150');
  await home();
  // Estimation
  await tab(page, 'Réglages');
  await button(page, /^Mon corps/).click();
  await page.getByLabel('Taille', { exact: true }).fill('183');
  await kill(page);
  await expect.soft(page.getByLabel('Taille', { exact: true })).toHaveValue('183');
  await home();
  // Un setup renommé
  await tab(page, 'Réglages');
  await button(page, /^Mon objectif/).click();
  await button(page, 'Plus : Prise douce').click();
  await button(page, 'Renommer').click();
  await page.getByLabel('Nom', { exact: true }).fill('Prise lente');
  await kill(page);
  await expect.soft(page.getByLabel('Nom', { exact: true })).toHaveValue('Prise lente');
});

test.describe('réseau coupé', () => {
  test.use({ serviceWorkers: 'allow' });
  test('règle 6 chaque écran et chaque feuille s’ouvre sans réseau, et dit ce qui manque', async ({ page }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(`page : ${error.message}`));
    page.on('console', (message) => message.type() === 'error' && !/ERR_INTERNET|Failed to load/.test(message.text()) && errors.push(message.text()));
    await page.addInitScript((key) => localStorage.setItem('kcal.key', key), KEY);
    await noOff(page);
    await openApp(page, { now, seed: everything });
    await page.evaluate(async () => void (await navigator.serviceWorker.ready));
    await page.waitForTimeout(3000);
    await page.context().setOffline(true);
    await page.reload(); // rouverte sans réseau
    await page.locator('nav').waitFor();
    const dialog = page.getByRole('dialog');
    const open = async (name: string, how: () => Promise<unknown>) => {
      for (let i = 0; i < 6 && (await page.evaluate(() => !!document.querySelector('[data-base][inert]'))); i++) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
      await tab(page, 'Accueil');
      try {
        await how();
        await page.waitForTimeout(900);
      } catch (error) {
        errors.push(`${name} : ${String(error).split('\n').slice(0, 1).join()}`);
      }
      const said = await page.evaluate(() => {
        const live = [...document.querySelectorAll<HTMLElement>('[role=dialog],[role=alertdialog],section[aria-label]')].filter((x) => !x.closest('[inert]') && x.getClientRects().length);
        return (live.at(-1) ?? document.querySelector('main'))!.innerText.replace(/\s+/g, ' ').slice(0, 330);
      });
      if (/À copier|erreur imprévue|n'a pas pu/i.test(said)) errors.push(`${name} : ${said}`);
    };
    const type = async (text: string) => (await plus(page).click(), search(page).fill(text));
    const menu = async (text: string, name: string, action: RegExp) => {
      await type(text);
      await button(page, `Plus : ${name}`).click();
      await dialog.getByRole('button', { name: action }).click();
    };
    await open('accueil', async () => {});
    await open('ajouter', () => plus(page).click());
    await open('en ligne', async () => (await type('skyr yoplait'), button(page, /^Produits en ligne/).click()));
    await open('étiquette', async () => (await plus(page).click(), button(page, 'Étiquette').click()));
    await open('code inconnu', async () => {
      await plus(page).click();
      await button(page, 'Code-barres').click();
      await button(page, 'Taper le code').click();
      await dialog.or(page.getByRole('region')).getByRole('textbox').last().fill('4006381333931');
      await page.keyboard.press('Enter');
    });
    await open('phrase', async () => (await type('deux œufs et du pain grillé'), await button(page, 'Lire la phrase').click(), button(page, "C'est bon").waitFor())); // A16
    await open('photo', async () => {
      await plus(page).click();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Photothèque').click()]);
      await chooser.setFiles({ name: 'repas.png', mimeType: 'image/png', buffer: Buffer.from(PIXEL, 'base64') });
    });
    await open('repas en attente', () => page.getByRole('main').getByRole('button', { name: /attente/ }).last().click());
    await open('portion', async () => (await type('chili du'), dialog.getByRole('button', { name: /^Chili du/ }).first().click()));
    await open('fiche', () => menu('granola', 'Granola maison', /^Modifier/));
    await open('recette', () => menu('chili du', 'Chili du dimanche', /^(Ouvrir|Modifier)/));
    await open('calendrier', () => page.locator('h1 button').click());
    await open('score', () => button(page, /^Score/).click());
    await open('progrès', () => tab(page, 'Progrès'));
    await open('pesées', async () => (await tab(page, 'Progrès'), button(page, /^Visé|^Choisir un poids visé/).click()));
    await open('réglages', () => tab(page, 'Réglages'));
    await open('vérifier la clé', async () => (await tab(page, 'Réglages'), await button(page, 'Vérifier').click(), page.getByText('Pas de réseau.').waitFor()));
    for (const name of [/^Cibles/, /^Mon objectif/, /^Mon corps/, /^Sources/]) await open(String(name), async () => (await tab(page, 'Réglages'), button(page, name).click()));
    expect(errors).toEqual([]);
  });
});
