import { expect, test, type Page } from '@playwright/test';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { smallPack } from '../src/db/pack.fixture.ts';
import { PACK_VERSION } from '../src/db/pack-version.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Recette de la partie 9, vue de l'écran : codes, fiches faites à la main, corrections, pannes. */
const now = '2026-12-24T12:30';
const seed = async () => {};
const SKYR = '3017620422003';
const UNKNOWN = '3000000000007';
const STORE = '2000000000008';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Produit' });
const inPanel = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });
const value = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const main = (page: Page) => page.getByRole('main');
const field = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const say = async (page: Page, what: string, where = page.locator('#root')) => {
  if (process.env.VOIR) console.log(`--- ${what}\n${(await where.innerText()).replace(/\n+/g, ' | ')}`);
};

type Off = { status?: number; product?: object; headers?: Record<string, string> } | 'hang' | 'abort';
const n = (v: number | string, unit = 'g') => ({ value: v, unit });
const fiche = (name: string, nutrients: object, more: object = {}, per = '100g'): Off => ({
  product: { product_name_fr: name, brands: 'Marque test', nutrition: { aggregated_set: { per, preparation: 'as_sold', nutrients } }, ...more },
});
const GOOD = { 'energy-kcal': n(57, 'kcal'), proteins: n(10), carbohydrates: n(4), fat: n(0.1) };
/** Open Food Facts simulé, réponse au choix ; les codes demandés. */
async function off(page: Page, reply: (code: string, i: number) => Off): Promise<string[]> {
  const asked: string[] = [];
  const headers = { 'access-control-allow-origin': '*' };
  await page.route('https://world.openfoodfacts.org/**', async (route) => {
    const code = new URL(route.request().url()).pathname.match(/(\d+)(\.json)?$/)?.[1] ?? '';
    asked.push(code);
    const answer = reply(code, asked.length - 1);
    if (answer === 'hang') return;
    if (answer === 'abort') return route.abort();
    if (!answer.product) return route.fulfill({ status: answer.status ?? 404, headers: { ...headers, ...answer.headers }, json: { status: 'failure', code } });
    return route.fulfill({ headers, json: { status: 'success', code, product: { code, ...answer.product } } });
  });
  return asked;
}
async function openScanner(page: Page) {
  await button(page, 'Ajouter').click();
  await button(page, 'Code-barres').click();
  await expect(button(page, 'Taper le code')).toBeVisible();
}
async function typeCode(page: Page, code: string) {
  await button(page, 'Taper le code').click();
  await page.locator('input[inputmode=numeric]').fill(code);
  await button(page, 'Chercher').click();
}
/** Le nom, 250 kcal, P 10, G 30, L 10, puis Enregistrer. */
async function fillFood(page: Page, name: string) {
  await value(page, 'Nom').fill(name);
  for (const [what, v] of [['Calories', '250'], ['Protéines', '10'], ['Glucides', '30'], ['Lipides', '10']] as const) await value(page, what).fill(v);
  await button(page, 'Enregistrer').click();
}
for (const [name, code] of [['code de magasin', STORE], ['code inconnu', UNKNOWN]] as const)
  test(`P7 ${name} : créé à la main, puis rescanné réseau coupé, il se retrouve`, async ({ page, context }) => {
    await off(page, () => ({}));
    await openApp(page, { now, seed });
    await openScanner(page);
    await typeCode(page, code);
    await say(page, name, panel(page));
    await inPanel(page, 'Créer').click();
    await fillFood(page, 'Poulet du rayon');
    await say(page, `${name}, créé`);
    await expect(button(page, /^1 aliment · 250\skcal$/)).toBeVisible();
    await context.setOffline(true);
    await button(page, 'Code-barres').click();
    await typeCode(page, code);
    await expect(panel(page)).toContainText('Poulet du rayon');
    await say(page, `${name}, rescanné`, panel(page));
    await expect(panel(page)).toContainText(/250\skcal/);
    await inPanel(page, 'Ajouter').click();
    await expect(main(page)).toContainText(/500\skcal/);
  });

test('P8 noté sans réseau, puis créé à la main : la ligne en attente se remplit', async ({ page }) => {
  await off(page, () => 'abort');
  await openApp(page, { now, seed });
  await openScanner(page);
  await typeCode(page, UNKNOWN);
  await inPanel(page, 'Ajouter').click();
  await expect(panel(page)).toHaveCount(0);
  await expect(main(page)).toContainText('à compléter');
  await main(page).getByRole('button', { name: new RegExp(`^Produit ${UNKNOWN}`) }).click();
  await page.waitForTimeout(400);
  await say(page, 'entrée à compléter', page.getByRole('region', { name: 'Entrée' }));
  await button(page, `Plus : Produit ${UNKNOWN}`).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Créer la fiche', exact: true }).click();
  await fillFood(page, 'Gâteau de mamie');
  await page.waitForTimeout(400);
  await say(page, 'ligne créée');
  await expect(page.getByRole('region', { name: 'Entrée' })).toContainText(/250\skcal/);
});

test('P8 deux fois le même code sans réseau, le réseau revient : les deux lignes se remplissent sans geste', async ({ page }) => {
  let broken = true;
  const asked = await off(page, () => (broken ? 'abort' : fiche('Skyr nature', GOOD)));
  await openApp(page, { now, seed });
  await openScanner(page);
  await typeCode(page, SKYR);
  await inPanel(page, 'Et un autre').click();
  await typeCode(page, SKYR);
  await inPanel(page, 'Ajouter').click();
  await expect(panel(page)).toHaveCount(0);
  broken = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(main(page)).toContainText('Skyr nature');
  await say(page, 'deux lignes');
  await expect(main(page)).toContainText(/114\skcal/);
  expect(asked.length).toBeLessThanOrEqual(3);
});

test('P6 un produit corrigé puis rescanné garde la correction ; l’entrée d’avant ne bouge pas', async ({ page }) => {
  await off(page, () => fiche('Skyr nature', GOOD, { serving_quantity: 150, serving_quantity_unit: 'g', serving_size: '150 g' }));
  await openApp(page, { now, seed });
  await openScanner(page);
  await typeCode(page, SKYR);
  await inPanel(page, 'Et un autre').click();
  await button(page, 'Retour').click();
  await field(page).fill('skyr');
  await button(page, 'Plus : Skyr nature').click();
  await say(page, 'menu du produit', page.getByRole('dialog').last());
  await page.getByRole('dialog').getByRole('button', { name: /Corriger|Modifier/ }).click();
  await value(page, 'Calories').fill('63');
  await button(page, 'Enregistrer').click();
  await say(page, 'corrigé');
  await field(page).fill('');
  await button(page, 'Code-barres').click();
  await typeCode(page, SKYR);
  await say(page, 'corrigé, rescanné', panel(page));
  await expect(panel(page)).toContainText(/95\skcal/); // 150 g à 63
  await inPanel(page, 'Ajouter').click();
  await say(page, 'les deux lignes');
  await expect(main(page)).toContainText(/180\skcal/); // 85,5 + 94,5
});

for (const [name, reply, words] of [
  ['kilojoules seuls', fiche('Barre', { ...GOOD, 'energy-kcal': undefined, 'energy-kj': n(1046, 'kJ') }), /250\skcal/],
  ['eau à zéro calorie', fiche('Eau', { 'energy-kcal': n(0, 'kcal'), proteins: n(0), carbohydrates: n(0), fat: n(0) }, {}, '100ml'), /0\skcal/],
  ['kcal seules', fiche('Mystère', { 'energy-kcal': n(120, 'kcal') }), /120\skcal/],
  ['kilojoules pris pour des calories', fiche('Biscuit', { ...GOOD, 'energy-kcal': n(1046, 'kcal'), carbohydrates: n(30), fat: n(10) }), /kilojoules/],
  ['nom en HTML, très long', fiche(`<img src=x onerror="window.pwn=1"> ${'Mousse au chocolat noir et éclats de noisettes '.repeat(5)}`, GOOD), /Mousse/],
  ['portion absurde', fiche('Chewing-gum', GOOD, { serving_quantity: 0, serving_size: '0 g', product_quantity: '1000000', product_quantity_unit: 'g' }), /57\skcal/],
  ['portion minuscule', fiche('Édulcorant', GOOD, { serving_quantity: 0.05, serving_quantity_unit: 'g', serving_size: '0.05 g' }), /kcal/],
  ['sans nom', fiche('', GOOD), /Produit 3017620422003/],
] as [string, Off, RegExp][])
  test(`P3 P5 fiche, ${name}`, async ({ page }) => {
    await off(page, () => reply);
    await openApp(page, { now, seed });
    await openScanner(page);
    await typeCode(page, SKYR);
    await expect(inPanel(page, 'Ajouter')).toBeVisible();
    await say(page, name, panel(page));
    await expect(panel(page)).toContainText(words);
    await checkScreen(page, `recette-produits-${name.replaceAll(/[ ,]+/g, '-')}`);
    await inPanel(page, 'Ajouter').click();
    await expect(panel(page)).toHaveCount(0);
    await say(page, `${name}, ajouté`);
    expect(await page.evaluate(() => (window as unknown as { pwn?: number }).pwn)).toBeUndefined();
  });

for (const [name, reply] of [['500', { status: 500 }], ['429', { status: 429, headers: { 'retry-after': '30' } }], ['muet', 'hang']] as [string, Off][])
  test(`P3 Open Food Facts en panne, ${name} : l’écran le dit et laisse noter`, async ({ page }) => {
    await off(page, () => reply);
    await openApp(page, { now, seed });
    await openScanner(page);
    await typeCode(page, SKYR);
    await page.waitForTimeout(500);
    await say(page, `${name}, au début`, panel(page));
    if (name === 'muet') await page.clock.runFor(11_000);
    await page.waitForTimeout(800);
    await say(page, name, panel(page));
    await checkScreen(page, `recette-produits-panne-${name}`);
    await inPanel(page, name === '429' ? 'Plus tard' : 'Ajouter').click();
    await expect(page.getByText(`Produit ${SKYR}`).first()).toBeVisible();
  });

test('P3 réseau lent : fermer pendant la recherche, scanner un autre code ; la réponse tardive ne remplace rien', async ({ page }) => {
  let late = () => {};
  const wait = new Promise<void>((done) => (late = done));
  const headers = { 'access-control-allow-origin': '*' };
  await page.route('https://world.openfoodfacts.org/**', async (route) => {
    const slow = route.request().url().includes(SKYR);
    if (slow) await wait;
    const { product } = fiche(slow ? 'Skyr lent' : 'Biscuit rapide', GOOD) as { product: object };
    await route.fulfill({ headers, json: { status: 'success', product: { code: slow ? SKYR : UNKNOWN, ...product } } }).catch(() => {});
  });
  await openApp(page, { now, seed });
  await openScanner(page);
  await typeCode(page, SKYR);
  await inPanel(page, 'Fermer').click();
  await typeCode(page, UNKNOWN);
  await expect(panel(page)).toContainText('Biscuit rapide');
  late();
  await page.waitForTimeout(600);
  await say(page, 'après la réponse lente', panel(page));
  await expect(panel(page)).toContainText('Biscuit rapide');
  await inPanel(page, 'Ajouter').dblclick().catch(() => {});
  await page.waitForTimeout(400);
  await expect(main(page).getByRole('listitem')).toHaveCount(1);
  await expect(main(page)).toContainText(/57\skcal/);
});

test.describe('avec le pack', () => {
  let file: Buffer;
  test.beforeAll(async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'kcal-pack-')), 'pack.sqlite');
    const products: Record<string, string | number>[] = [
      { code: SKYR, name: 'Nutella', brand: 'Ferrero', kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, serving: 15 },
      { code: '3000000000014', name: 'Skyr vanille', brand: 'Siggis', kcal: 80, protein: 9, carbs: 10, fat: 0.2 },
    ];
    await (await smallPack(products, PACK_VERSION, path)).close();
    file = await readFile(path);
  });

  test('P11 P12 P6 un produit du pack jamais scanné : cherché, corrigé, rescanné, réseau coupé', async ({ page }) => {
    await page.route('**/produits_fr.sqlite*', (route) => route.fulfill({ body: file }));
    const asked = await off(page, () => 'abort');
    await openApp(page, { now, seed });
    await button(page, 'Réglages').click();
    await expect(page.getByText(/2 produits hors ligne/)).toBeVisible();
    await button(page, 'Accueil').click();
    await button(page, 'Ajouter').click();
    await field(page).fill('nutella');
    await say(page, 'pack, recherche', page.getByRole('dialog').last());
    await button(page, 'Ajouter Nutella').click();
    await expect(button(page, /^1 aliment · /)).toBeVisible();
    await field(page).fill('nutella');
    await page.waitForTimeout(400);
    await expect(button(page, 'Ajouter Nutella')).toHaveCount(1);
    await button(page, 'Plus : Nutella').click();
    await page.getByRole('dialog').getByRole('button', { name: /Corriger|Modifier/ }).click();
    await value(page, 'Calories').fill('530');
    await button(page, 'Enregistrer').click();
    await field(page).fill('');
    await button(page, 'Code-barres').click();
    await typeCode(page, SKYR);
    await say(page, 'pack, rescanné', panel(page));
    await expect(panel(page)).toContainText(/80\skcal/); // 15 g à 530
    expect(asked).toEqual([]);
  });

  test('P8 P11 une ligne notée avant l’arrivée du pack se remplit quand il arrive', async ({ page }) => {
    let arrive = () => {};
    const arrived = new Promise<void>((done) => (arrive = done));
    await page.route('**/produits_fr.sqlite*', async (route) => (await arrived, route.fulfill({ body: file })));
    await off(page, () => 'abort');
    await openApp(page, { now, seed });
    await openScanner(page);
    await typeCode(page, SKYR);
    await inPanel(page, 'Ajouter').click();
    arrive();
    await page.waitForTimeout(2500);
    await say(page, 'pack arrivé');
    await page.reload();
    await expect(page.getByText('Nutella').first()).toBeVisible();
  });
});

test('P7 P8 « Plus tard », puis le même code créé à la main au scanner : la ligne d’avant se remplit aussi', async ({ page }) => {
  await off(page, () => ({}));
  await openApp(page, { now, seed });
  await openScanner(page);
  await typeCode(page, UNKNOWN);
  await inPanel(page, 'Plus tard').click();
  await expect(panel(page)).toHaveCount(0);
  await openScanner(page);
  await typeCode(page, UNKNOWN);
  await inPanel(page, 'Créer').click();
  await fillFood(page, 'Gâteau de mamie');
  await expect(button(page, /^1 aliment · 250\skcal$/)).toBeVisible();
  await button(page, 'Terminé').click();
  await page.waitForTimeout(400);
  await say(page, 'plus tard puis créé');
  await expect(main(page)).not.toContainText('à compléter');
  await expect(main(page)).toContainText(/500\skcal/);
});

test('P8 un code noté sans réseau, inconnu au retour : la ligne ne promet plus des valeurs à venir', async ({ page }) => {
  let broken = true;
  const asked = await off(page, () => (broken ? 'abort' : {}));
  await openApp(page, { now, seed });
  await openScanner(page);
  await typeCode(page, UNKNOWN);
  await inPanel(page, 'Ajouter').click();
  broken = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => asked.length).toBeGreaterThan(1);
  await main(page).getByRole('button', { name: new RegExp(`^Produit ${UNKNOWN}`) }).click();
  await page.waitForTimeout(300);
  const region = page.getByRole('region', { name: 'Entrée' });
  await say(page, 'inconnu au retour', region);
  await button(page, `Plus : Produit ${UNKNOWN}`).click();
  await say(page, 'inconnu, menu de la ligne', page.getByRole('dialog').last());
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await region.getByRole('button', { name: new RegExp(`^Produit ${UNKNOWN}`) }).click();
  await page.waitForTimeout(400);
  await say(page, 'inconnu, ligne ouverte');
  await expect(region).not.toContainText('valeurs à venir');
});

for (const [typed, kcal] of [['', '57'], ['0', '57'], ['-5', '57'], ['999999', '2 850'], ['1,5,5', '57']] as const)
  test(`J12 quantité « ${typed} » tapée dans le panneau, puis « Ajouter »`, async ({ page }) => {
    await off(page, () => fiche('Skyr nature', GOOD));
    await openApp(page, { now, seed });
    await openScanner(page);
    await typeCode(page, SKYR);
    await panel(page).getByRole('textbox', { name: 'Quantité' }).fill(typed);
    await inPanel(page, 'Ajouter').click();
    await page.waitForTimeout(800);
    await say(page, `quantité « ${typed} », attendu ${kcal}`, main(page));
    if (await panel(page).isVisible()) await say(page, 'le panneau reste', panel(page));
    await expect(main(page)).not.toContainText(/au moins|NaN|-/);
  });

test('A12 P3 un aliment à code supprimé : le code rescanné repart de zéro', async ({ page }) => {
  await off(page, () => ({}));
  await openApp(page, { now, seed });
  await openScanner(page);
  await typeCode(page, STORE);
  await inPanel(page, 'Créer').click();
  await fillFood(page, 'Poulet du rayon');
  await field(page).fill('poulet du rayon');
  await button(page, 'Plus : Poulet du rayon').click();
  await say(page, 'menu perso', page.getByRole('dialog').last());
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer la fiche', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();
  await field(page).fill('');
  await button(page, 'Code-barres').click();
  await typeCode(page, STORE);
  await expect(panel(page)).toContainText('Ce code est propre au magasin.');
});

