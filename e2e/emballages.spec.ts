import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { smallPack } from '../src/db/pack.fixture.ts';
import { PACK_VERSION } from '../src/db/pack-version.ts';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';
import { LASAGNE, MOUSSAKA, offProduct, simulateOff } from './off.ts';

/** Un plat préparé scanné entre avec ses aliments (P13, P14, A17). Les règles se prouvent dans Node, src/off/parts.test.ts ; ici, les écrans. */
const now = '2026-12-25T19:30';
const FOODS = { [MOUSSAKA]: offProduct(MOUSSAKA, { product_name_fr: 'Moussaka' }), [LASAGNE]: offProduct(LASAGNE) };
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page) => page.getByRole('dialog', { name: 'Produit' });
const inCard = (page: Page, name: string) => card(page).getByRole('button', { name, exact: true });
/** La carte du repas, sur l'accueil : le nom d'un plat, puis ses calories. */
const meal = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name: new RegExp(`^${name}`) });
/** Une part : l'étiquette dit 384 kcal ; ses douze aliments en font 362. */
const [WHOLE, FOODS_SUM] = [/384\skcal/, /362\skcal/];

async function scan(page: Page, code: string) {
  await plus(page).click();
  await button(page, 'Code-barres').click();
  await button(page, 'Taper le code').click();
  await page.locator('input[inputmode=numeric]').fill(code);
  await button(page, 'Chercher').click();
}
const back = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

/** Un pack où ne se trouve que la moussaka, sans sa liste d'ingrédients. */
let pack: Buffer;
test.beforeAll(async () => {
  const path = join(await mkdtemp(join(tmpdir(), 'kcal-pack-')), 'pack.sqlite');
  const label = { kcal: 128, protein: 7.7, carbs: 6.6, fat: 7.6, fiber: 1.1, sugars: 3.7, salt: 0.67 };
  await (await smallPack([{ code: MOUSSAKA, name: 'Moussaka', brand: 'Fleury Michon', ...label, serving: 300, content: 300, image: 'front_fr.1123', dish: 1, family: 'dish' }], PACK_VERSION, path)).close();
  pack = await readFile(path);
});
/** L'appli avec ce pack, prêt. */
async function openWithPack(page: Page, seed: (db: Db) => Promise<void> = async () => {}) {
  await page.route('**/produits_fr.sqlite*', (route) => route.fulfill({ body: pack }));
  await openApp(page, { now, seed });
  await button(page, 'Réglages').click();
  await expect(page.getByText(/1 produit.? hors ligne/)).toBeVisible();
  await button(page, 'Accueil').click();
}

test('P13 A17 A19 une moussaka scannée montre sa photo, sa part et ses douze aliments ; « Ajouter » les ajoute, sous son nom', async ({ page }) => {
  const asked = await simulateOff(page, FOODS);
  await openApp(page, { now, seed: async () => {} });
  await page.route('https://images.openfoodfacts.org/**', async (route) =>
    route.fulfill({ body: await readFile('doc/specs/v2/maquettes/images/produits/moussaka.jpg'), headers: { 'access-control-allow-origin': '*' } }),
  );
  await scan(page, MOUSSAKA);
  await expect(card(page)).toContainText('12 aliments');
  await expect(card(page)).toContainText(WHOLE); // les valeurs montrées restent celles de l'étiquette
  await expect(card(page).getByRole('textbox', { name: 'Quantité' })).toHaveValue('1');
  await expect(card(page).getByRole('radio', { name: 'part (300 g)' })).toBeChecked();
  await expect(card(page).locator('img')).toHaveAttribute('src', /openfoodfacts.*4786\/front_fr\.1123\.200\.jpg$/);
  await checkScreen(page, 'emballages-decompose');
  await inCard(page, 'Ajouter').click();
  await expect(meal(page, 'Moussaka')).toContainText(FOODS_SUM);
  await meal(page, 'Moussaka').click();
  await expect(page.getByRole('button', { name: /, \S+ grammes?, / })).toHaveCount(12);
  expect(asked).toEqual([MOUSSAKA]);
});

test('P13 des lasagnes dont la liste ne suffit pas le disent, et s’ajoutent telles quelles', async ({ page }) => {
  await simulateOff(page, FOODS);
  await openApp(page, { now, seed: async () => {} });
  await scan(page, LASAGNE);
  await expect(card(page)).toContainText("Sa liste d'ingrédients ne suffit pas.");
  await checkScreen(page, 'emballages-tel-quel');
  await inCard(page, 'Ajouter').click();
  await expect(meal(page, 'Lasagnes')).toContainText(/399\skcal/);
});

test('P13 rescannée sans réseau, elle entre encore avec ses aliments ; la moitié d’une part en fait la moitié', async ({ page }) => {
  let network = true;
  const asked = await simulateOff(page, FOODS, () => !network);
  await openApp(page, { now, seed: async () => {} });
  await scan(page, MOUSSAKA);
  await inCard(page, 'Fermer').click();
  await button(page, 'Retour').click();
  await button(page, 'Terminé').click();
  network = false;
  await page.context().setOffline(true);
  await scan(page, MOUSSAKA);
  await expect(card(page)).toContainText('12 aliments');
  await card(page).getByRole('textbox', { name: 'Quantité' }).fill('0,5');
  await inCard(page, 'Ajouter').click();
  await expect(meal(page, 'Moussaka')).toContainText(/181\skcal/);
  expect(asked).toEqual([MOUSSAKA]);
});

test('P13 trouvée dans le pack, sans réseau, elle s’ajoute telle quelle ; le réseau revenu le jour même, ses aliments la remplacent sans rien dire', async ({ page }) => {
  let network = false;
  await simulateOff(page, FOODS, () => !network);
  await openWithPack(page);
  await scan(page, MOUSSAKA);
  await expect(card(page)).toContainText("Tel quel pour l'instant.");
  await checkScreen(page, 'emballages-pour-l-instant');
  await inCard(page, 'Ajouter').click();
  await expect(meal(page, 'Moussaka')).toContainText(WHOLE);
  await page.waitForTimeout(600); // la base de repli s'écrit un peu après
  await page.reload(); // l'attente survit à une fermeture
  await expect(meal(page, 'Moussaka')).toContainText(WHOLE);
  network = true;
  await back(page);
  await expect(meal(page, 'Moussaka')).toContainText(FOODS_SUM);
  await expect(page.getByText(/complété|Décomposé/)).toHaveCount(0);
});

test('P13 une liste arrivée le lendemain ne change rien au repas', async ({ page }) => {
  let network = false;
  const asked = await simulateOff(page, FOODS, () => !network);
  await openWithPack(page);
  await scan(page, MOUSSAKA);
  await inCard(page, 'Ajouter').click();
  await expect(meal(page, 'Moussaka')).toContainText(WHOLE);
  await page.clock.setSystemTime(new Date('2026-12-26T08:00'));
  network = true;
  const before = asked.length;
  await back(page);
  await expect.poll(() => asked.length).toBeGreaterThan(before); // sa liste se lit quand même : « Décomposer » et le prochain scan s'en serviront
  await scan(page, MOUSSAKA);
  await expect(card(page)).toContainText('12 aliments');
  await inCard(page, 'Fermer').click();
  await button(page, 'Retour').click();
  await button(page, 'Terminé').click();
  await expect(meal(page, 'Moussaka')).toContainText(WHOLE);
});

test('P8 P13 notée sans réseau ni pack, elle se remplit au retour, puis se décompose', async ({ page }) => {
  let network = false;
  await simulateOff(page, FOODS, () => !network);
  await openApp(page, { now, seed: async () => {} });
  await scan(page, MOUSSAKA);
  await expect(card(page)).toContainText('Pas de réseau. Produit noté, valeurs à venir.');
  await inCard(page, 'Ajouter').click();
  await expect(meal(page, `Produit ${MOUSSAKA}`)).toBeVisible();
  network = true;
  await back(page);
  await expect(page.getByText('1 produit complété')).toBeVisible();
  await expect(meal(page, 'Moussaka')).toContainText(/121\skcal/); // 100 g par défaut (P8)
});

test('P3 un produit gardé de l’ancienne version se complète derrière : la photo et les aliments arrivent, ses valeurs corrigées restent', async ({ page }) => {
  const asked = await simulateOff(page, FOODS);
  await openApp(page, {
    now,
    seed: async (db) => {
      const { lastId } = await db.run("INSERT INTO food (source, source_code, name, brand, kcal, protein, carbs, fat) VALUES ('off', ?, 'Moussaka', 'Fleury Michon', 128, 7.7, 6.6, 7.6)", [MOUSSAKA]);
      await db.run("INSERT INTO food_correction (food_id, field, value) VALUES (?, 'kcal', 130)", [lastId]);
    },
  });
  await expect.poll(() => asked).toEqual([MOUSSAKA]);
  await scan(page, MOUSSAKA);
  await expect(card(page)).toContainText('12 aliments');
  await expect(card(page)).toContainText(/390\skcal/); // 300 g, faute d'une portion écrite, à 130
  expect(asked).toEqual([MOUSSAKA]);
});
