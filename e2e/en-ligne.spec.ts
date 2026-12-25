import { expect, test, type Page, type Route } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Les produits dans la feuille d'ajout : le bouton Code-barres, la recherche en ligne, la marque et le badge. */
const now = '2026-12-24T12:30';
const SKYR = '3017620422003';
const HITS = [
  { code: SKYR, product_name: 'Skyr nature', brands: ['xx:Marque test'], quantity: '450 g' },
  { code: '3228857000852', product_name: 'Skyr vanille' },
];
const nutrient = (value: number, unit = 'g') => ({ value, unit });
const PRODUCT = {
  status: 'success',
  product: {
    code: SKYR,
    product_name_fr: 'Skyr nature',
    brands: 'Marque test',
    nutrition: {
      aggregated_set: {
        per: '100g',
        preparation: 'as_sold',
        nutrients: { 'energy-kcal': nutrient(57, 'kcal'), proteins: nutrient(10), carbohydrates: nutrient(4), fat: nutrient(0.1) },
      },
    },
  },
};

const sheet = (page: Page) => page.getByRole('dialog');
const field = (page: Page) => page.getByLabel('Chercher un aliment');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const online = (page: Page) => button(page, 'Produits en ligne');
/** La rangée d'un produit, par son nom. */
const row = (page: Page, name: RegExp) => sheet(page).getByRole('listitem').filter({ has: page.getByRole('button', { name }) });
const cors = { 'access-control-allow-origin': '*' };

/** Open Food Facts simulé. Rend le nombre d'appels de chaque sorte. */
async function simulate(page: Page, answers: { search?: (route: Route) => unknown; product?: (route: Route) => unknown } = {}) {
  const calls = { search: 0, product: 0 };
  await page.route('https://search.openfoodfacts.org/**', async (route) => {
    calls.search++;
    await (answers.search ?? ((r) => r.fulfill({ json: { hits: HITS }, headers: cors })))(route);
  });
  await page.route('https://world.openfoodfacts.org/**', async (route) => {
    calls.product++;
    await (answers.product ?? ((r) => r.fulfill({ json: PRODUCT, headers: cors })))(route);
  });
  return calls;
}

async function search(page: Page, text = 'skyr') {
  await plus(page).click();
  await field(page).fill(text);
}

/** Un produit déjà lu, à la fiche douteuse. */
const doubtful = async (db: Db) => {
  await db.run(
    `INSERT INTO food (source, source_code, name, brand, basis, kcal, quality_note, parts_at)
     VALUES ('off', ?, 'Skyr nature', 'Marque test', 'g', 57, 'sucres > glucides', '2026-12-20T12:00:00Z')`,
    [SKYR],
  );
};

test('P1 « Code-barres », sous le champ, ouvre le scanner ; absent dès qu’un texte est tapé', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await expect(button(page, 'Code-barres')).toBeVisible();
  await checkScreen(page, 'en-ligne-facons');
  await field(page).fill('s');
  await expect(button(page, 'Code-barres')).toBeHidden();
  await field(page).fill('');
  await button(page, 'Code-barres').click();
  await expect(page.getByRole('heading', { name: 'Code-barres' }).first()).toBeVisible();
});

test('P9 un appui, un appel, jamais à la frappe ; dès deux lettres, juste avant « Créer »', async ({ page }) => {
  const calls = await simulate(page);
  await openApp(page, { now, seed: async () => {} });
  await search(page, 's');
  await expect(online(page)).toBeHidden();
  await field(page).fill('skyr');
  const rows = sheet(page).getByRole('listitem');
  for (const [i, text] of ['Créer la recette “skyr”', 'Créer “skyr”', 'Produits en ligne'].entries())
    await expect(rows.nth(-1 - i)).toHaveText(text);
  expect(calls.search).toBe(0);
  await online(page).click();
  await expect(row(page, /^Skyr nature/)).toHaveText(/Marque test.*450 g/);
  await expect(row(page, /^Skyr vanille/)).toBeVisible();
  expect(calls).toEqual({ search: 1, product: 0 });
  await checkScreen(page, 'en-ligne-resultats');
});

test('P9 le + lit la fiche par son code, ajoute et vide le champ', async ({ page }) => {
  const calls = await simulate(page);
  await openApp(page, { now, seed: async () => {} });
  await search(page);
  await online(page).click();
  await button(page, 'Ajouter Skyr nature').dblclick();
  await expect(button(page, /^1 aliment · 57\skcal$/)).toBeVisible();
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeFocused();
  expect(calls).toEqual({ search: 1, product: 1 });
  // Lu une fois, le produit se retrouve dans la recherche ordinaire.
  await field(page).fill('skyr');
  await expect(button(page, 'Ajouter Skyr nature')).toBeVisible();
});

test('P9 toucher un produit en ligne l’ajoute et ouvre l’entrée', async ({ page }) => {
  await simulate(page);
  await openApp(page, { now, seed: async () => {} });
  await search(page);
  await online(page).click();
  await page.getByRole('button', { name: /^Skyr nature/ }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Quantité' })).toHaveValue('100');
});

test('P9 en changeant l’aliment d’une ligne, le produit en ligne la remplace', async ({ page }) => {
  await simulate(page);
  const seed = async (db: Db) => {
    const entryId = await createEntry(db, { day: '2026-12-24', time: '12:30' });
    const egg = await db.get<{ id: number }>("SELECT id FROM food WHERE source_code = '22000'");
    const replaceLineId = await addLine(db, entryId, egg!.id, { quantity: 80, unit_label: 'g', unit_amount: 1 });
    const layers = [{ id: 1, kind: 'sheet', sheet: { name: 'add', entryId, replaceLineId } }];
    await writeState(db, 'draft.search', { value: 'skyr', layers, day: '2026-12-24', leftOn: '2026-12-24' });
  };
  await openApp(page, { now, seed });
  await online(page).click();
  await expect(button(page, 'Ajouter Skyr nature')).toHaveCount(0);
  await page.getByRole('button', { name: /^Skyr nature/ }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Quantité' })).toHaveValue('80');
  await expect(page.getByText('Oeuf cru')).toHaveCount(0);
});

test('P9 pendant l’appel, la rangée le dit ; en panne, une phrase et « Réessayer »', async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  let broken = true;
  const calls = await simulate(page, {
    search: async (route) => {
      await held;
      await (broken ? route.fulfill({ status: 500, headers: cors }) : route.fulfill({ json: { hits: [] }, headers: cors }));
    },
  });
  await openApp(page, { now, seed: async () => {} });
  await search(page);
  await online(page).click();
  const waiting = button(page, 'Produits en ligne Recherche…');
  await expect(waiting).toBeVisible();
  await waiting.click();
  expect(calls.search).toBe(1);
  answer();
  await expect(page.getByText('Open Food Facts ne répond pas.')).toBeVisible();
  await checkScreen(page, 'en-ligne-panne');
  broken = false;
  await button(page, 'Réessayer').click();
  await expect(page.getByText('Aucun produit en ligne pour “skyr”.')).toBeVisible();
});

test('P9 sans réseau, la recherche et la lecture d’un produit le disent', async ({ page }) => {
  let network = false;
  const answer = (json: object) => (route: Route) =>
    network ? route.fulfill({ json, headers: cors }) : route.abort('internetdisconnected');
  await simulate(page, { search: answer({ hits: HITS }), product: answer(PRODUCT) });
  await openApp(page, { now, seed: async () => {} });
  await search(page);
  await online(page).click();
  await expect(page.getByText('Pas de réseau.')).toBeVisible();
  network = true;
  await button(page, 'Réessayer').click();
  await expect(row(page, /^Skyr nature/)).toBeVisible();
  network = false;
  await button(page, 'Ajouter Skyr nature').click();
  await expect(row(page, /^Skyr nature/)).toContainText('Fiche pas encore lue');
  await checkScreen(page, 'en-ligne-lecture');
  network = true;
  await button(page, 'Réessayer').click();
  await expect(button(page, /^1 aliment ·/)).toBeVisible();
});

test('P9 limite d’Open Food Facts atteinte : dit combien attendre', async ({ page }) => {
  await simulate(page, { search: (route) => route.fulfill({ json: { hits: [] }, headers: cors }) });
  await openApp(page, { now, seed: async () => {} });
  await search(page);
  for (const text of ['aa', 'bb', 'cc', 'dd', 'ee', 'ff', 'gg', 'hh', 'ii', 'jj']) {
    await field(page).fill(text);
    await online(page).click();
    await expect(page.getByText(`Aucun produit en ligne pour “${text}”.`)).toBeVisible();
  }
  await field(page).fill('kk');
  await online(page).click();
  await expect(page.getByText(/^Trop de recherches d'un coup\. Réessaie dans \d+\ss\.$/)).toBeVisible();
});

test('P9 feuille fermée pendant la lecture : rien ne s’ajoute, et c’est dit', async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await simulate(page, { product: (route) => held.then(() => route.fulfill({ json: PRODUCT, headers: cors })) });
  await openApp(page, { now, seed: async () => {} });
  await search(page);
  await online(page).click();
  await button(page, 'Ajouter Skyr nature').click();
  await expect(row(page, /^Skyr nature/)).toContainText('Lecture…');
  await button(page, 'Terminé').click();
  await expect(sheet(page)).toBeHidden();
  answer();
  await expect(page.getByText('Pas ajouté : Skyr nature.')).toBeVisible();
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
});

test('P5 un produit montre sa marque et le badge « valeurs douteuses »', async ({ page }) => {
  await openApp(page, { now, seed: doubtful });
  await search(page);
  await expect(row(page, /^Skyr nature/)).toHaveText(/Skyr nature valeurs douteuses Marque test 57\skcal pour 100\sg/);
  await checkScreen(page, 'en-ligne-badge');
});

test('P9 l’aliment suivant se tape pendant la lecture : le produit s’ajoute sans effacer la frappe', async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  await simulate(page, { product: (route) => held.then(() => route.fulfill({ json: PRODUCT, headers: cors })) });
  await openApp(page, { now, seed: async () => {} });
  await search(page);
  await online(page).click();
  await button(page, 'Ajouter Skyr nature').click();
  await field(page).fill('riz');
  await expect(online(page)).toBeVisible();
  answer();
  await expect(button(page, /^1 aliment · 57\skcal$/)).toBeVisible();
  await expect(field(page)).toHaveValue('riz');
});
