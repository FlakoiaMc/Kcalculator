import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { smallPack } from '../src/db/pack.fixture.ts';
import { PACK_VERSION } from '../src/db/pack-version.ts';
import { openApp, plus } from './app.ts';
import { letterAnswer } from './bibliotheque.ts';
import { checkScreen } from './ecran.ts';
import { simulateOff } from './off.ts';

const now = '2026-12-24T12:30';
const FILE = '**/produits_fr.sqlite*';
const CODE = '3017620422003';
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name });
const status = (page: Page) => page.getByRole('listitem').filter({ hasText: /produits hors ligne/i });

/** L'écran entier, puis la section, qui est sous la ligne de flottaison. */
const look = async (page: Page, name: string) => {
  await expect(page.getByText('Aucune sauvegarde.')).toBeVisible();
  await status(page).evaluate((row) => row.scrollIntoView({ block: 'center' }));
  await checkScreen(page, name);
};

/** Un vrai fichier SQLite de trois produits. */
let file: Buffer;
test.beforeAll(async () => {
  const path = join(await mkdtemp(join(tmpdir(), 'kcal-pack-')), 'pack.sqlite');
  const values = { protein: 6.3, carbs: 57.5, fat: 30.9, serving: 15 };
  const products = [{ code: CODE, name: 'Nutella', brand: 'Ferrero', kcal: 539, ...values }, { name: 'Skyr' }, { name: 'Pesto' }];
  await (await smallPack(products, PACK_VERSION, path)).close();
  file = await readFile(path);
});

test('P11 le pack arrive derrière, se range à part, et un code se lit ensuite sans réseau', async ({ page }) => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => (arrive = resolve));
  let calls = 0;
  await page.route(FILE, async (route) => {
    calls++;
    await arrived;
    await route.fulfill({ body: file });
  });
  const asked = await simulateOff(page, {}, true);
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Réglages').click();
  await expect(status(page)).toContainText('En cours');
  await look(page, 'pack-en-cours');
  arrive();
  await expect(status(page)).toHaveText('3 produits hors ligne');
  await look(page, 'pack-pret');

  await page.reload();
  await tab(page, 'Réglages').click();
  await expect(status(page)).toHaveText('3 produits hors ligne');
  expect(calls, 'rangé, il ne se recharge pas').toBe(1);

  await tab(page, 'Accueil').click();
  await plus(page).click();
  await page.getByRole('button', { name: 'Code-barres', exact: true }).click();
  await page.getByRole('button', { name: 'Taper le code', exact: true }).click();
  await page.locator('input[inputmode=numeric]').fill(CODE);
  await page.getByRole('button', { name: 'Chercher', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Produit' })).toContainText(/Nutella[\s\S]*81\s*kcal/); // une part de 15 g
  expect(asked).toEqual([]);
});

test('P11 un pack coupé en route est jeté sans rien dire, et repris au retour du réseau', async ({ page }) => {
  let body = file.subarray(0, file.length / 2);
  await page.route(FILE, (route) => route.fulfill({ body }));
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Réglages').click();
  await expect(status(page)).toContainText('Dès que tu auras du réseau');
  await expect(page.getByText('Quelque chose n’a pas marché')).toHaveCount(0);
  await look(page, 'pack-attend');
  body = file;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(status(page)).toHaveText('3 produits hors ligne');
});

test('R8 D16 le pack arrivé, la bibliothèque suit, sans écran qui la demande et sans rien calculer ; l’onglet s’ouvre ensuite sans réseau', async ({ page }) => {
  const asked: string[] = [];
  await page.route(FILE, (route) => route.fulfill({ body: file }));
  await openApp(page, { now });
  await page.route('https://www.themealdb.com/api/**', (route) => {
    const letter = new URL(route.request().url()).searchParams.get('f')!;
    asked.push(letter);
    return route.fulfill({ json: letterAnswer(letter), headers: { 'access-control-allow-origin': '*' } });
  });
  await expect.poll(() => asked.length).toBe(26);
  await page.reload();
  await tab(page, 'Recettes').click();
  await expect(page.getByRole('heading', { name: 'Selon ton envie' })).toBeVisible();
  expect(asked, 'rangée, elle ne se redemande pas').toHaveLength(26);
});
