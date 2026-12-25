import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Db, SqlValue } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { PACK_VERSION } from '../src/db/pack-version.ts';
import { smallPack } from '../src/db/pack.fixture.ts';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Les produits du pack dans la feuille d'ajout, avec un petit pack fabriqué ici. */
const now = '2026-12-24T12:30';
const PRODUCTS: Record<string, SqlValue>[] = [
  { code: '3017620422003', name: 'Nutella', brand: 'Ferrero', kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, serving: 15 },
  { code: '3017620425035', name: 'Nutella Biscuits', brand: 'Ferrero', kcal: 513 },
  { code: '5449000214911', name: 'Coca-Cola Original', brand: 'Coca-Cola', basis: 'ml', kcal: 42, serving: 330 },
  { code: '3329770077003', name: 'Skyr nature', brand: 'Yoplait', kcal: 57, serving: 140 },
];

let bytes: Promise<Buffer> | undefined;
const packFile = () =>
  (bytes ??= (async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'kcal-')), 'pack.db');
    await (await smallPack(PRODUCTS, PACK_VERSION, path)).close();
    return readFile(path);
  })());

const sheet = (page: Page) => page.getByRole('dialog');
const field = (page: Page) => page.getByLabel('Chercher un aliment');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const products = (page: Page) => sheet(page).getByRole('list', { name: 'Produits', exact: true });
/** Une rangée, par ce que VoiceOver en lit : son image est muette. */
const row = (page: Page, name: RegExp) => sheet(page).getByRole('listitem').getByRole('button', { name });

/** L'appli, son pack arrivé, puis la feuille d'ajout. */
async function open(page: Page, seed: (db: Db) => Promise<void> = async () => {}) {
  const pack = await packFile();
  await page.route('**/produits_fr.sqlite*', (route) => route.fulfill({ body: pack }));
  await openApp(page, { now, seed });
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByText(/produits hors ligne/)).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Accueil' }).click();
  await plus(page).click();
}

test('P12 A18 les produits du pack suivent les aliments, dans le même groupe, avant « Produits en ligne »', async ({ page }) => {
  await open(page);
  await field(page).fill('nutella');
  await expect(row(page, /^Nutella(?! Biscuits)/)).toHaveText(/Ferrero.*539\s*kcal pour 100\s*g/);
  await expect(sheet(page).getByRole('heading', { level: 2 })).toHaveText(['Aliments et produits']);
  const lists = sheet(page).locator('ul[aria-label]');
  expect(await lists.evaluateAll((all) => all.map((list) => list.getAttribute('aria-label')))).toEqual(['Résultats', 'Produits']);
  const rows = await sheet(page).getByRole('listitem').allInnerTexts();
  expect(rows.findIndex((text) => /Nutella/.test(text))).toBeLessThan(rows.findIndex((text) => /Produits en ligne/.test(text)));
  await checkScreen(page, 'recherche-pack');
});

test('A11 un produit du pack montre la quantité et les calories de son + ; sans portion, 100 g', async ({ page }) => {
  await open(page);
  await field(page).fill('nutella');
  await expect(row(page, /^Nutella(?! Biscuits)/)).toContainText(/1\spart, 15\sg/);
  await expect(row(page, /^Nutella(?! Biscuits)/)).toContainText(/(^|\D)81\skcal/);
  await expect(row(page, /^Nutella Biscuits/)).toContainText(/100\sg.*513\skcal/);
  await field(page).fill('coca cola');
  await expect(row(page, /^Coca-Cola Original/)).toContainText(/330\sml/);
  await expect(row(page, /^Coca-Cola Original/)).toContainText(/(^|\D)139\skcal/);
});

test('P12 le + recopie le produit et l’ajoute ; ensuite, il ne se montre qu’une fois', async ({ page }) => {
  await open(page);
  await field(page).fill('nutella ferrero');
  await button(page, 'Ajouter Nutella').click();
  await expect(button(page, /^1 aliment · 81\skcal$/)).toBeVisible(); // une portion de 15 g
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeFocused();
  await field(page).fill('nutella');
  await expect(row(page, /^Nutella Biscuits/)).toBeVisible();
  await expect(button(page, 'Ajouter Nutella')).toHaveCount(1);
  await expect(sheet(page).getByRole('list', { name: 'Déjà utilisés' }).getByRole('button', { name: 'Ajouter Nutella', exact: true })).toBeVisible();
});

test('P12 toucher un produit l’ajoute et ouvre sa ligne', async ({ page }) => {
  await open(page);
  await field(page).fill('skyr yoplait');
  await row(page, /^Skyr nature/).click();
  await expect(sheet(page)).toBeHidden();
  await expect(button(page, /^Skyr nature, 1 part, 140 grammes/)).toBeVisible();
});

test('P12 une réponse en retard sur la frappe se jette', async ({ page }) => {
  await open(page);
  await field(page).fill('nutella');
  await expect(products(page)).toBeVisible();
  await field(page).fill('coca');
  await field(page).fill('xqzw');
  await expect(sheet(page).getByText('Rien pour “xqzw”.')).toBeVisible();
  await expect(products(page)).toBeHidden();
});

test('P12 sans pack, la recherche ne change pas', async ({ page }) => {
  await page.route('**/produits_fr.sqlite*', (route) => route.abort());
  await openApp(page, { now, seed: async (db) => void (await createFood(db, { name: 'Zyxo', basis: 'g', unit: null, kcal: 1, protein: 0, carbs: 0, fat: 0, fiber: null, sugars: null, salt: null })) });
  await plus(page).click();
  await field(page).fill('zyxo');
  await expect(button(page, 'Ajouter Zyxo')).toBeVisible();
  await field(page).fill('xqzw');
  await expect(sheet(page).getByText('Rien pour “xqzw”.')).toBeVisible();
  await expect(sheet(page).getByRole('listitem').first()).toHaveText(/Détailler|Produits en ligne/);
  await expect(products(page)).toBeHidden();
});
