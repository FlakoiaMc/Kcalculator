import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import { openApp, plus } from './app.ts';
import { photoOf } from './codes.ts';
import { checkScreen } from './ecran.ts';
import { simulateOff } from './off.ts';

/** Le scanner sans caméra : ce Chromium n'en a pas. La caméra simulée est dans scanner-camera.spec.ts. */
const DAY = '2026-12-24';
const SKYR = '3017620422003';
const UNKNOWN = '3000000000007';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('dialog', { name: 'Produit' });
const inPanel = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true });

async function openScanner(page: Page) {
  await openApp(page, { now: `${DAY}T12:30`, seed: async () => {} });
  await plus(page).click();
  await button(page, 'Code-barres').click();
  await expect(page.getByText("Pas d'accès à la caméra.")).toBeVisible();
}
const photo = async (page: Page, code: string) => page.getByLabel('Photo du code').setInputFiles(await photoOf(code));
async function typeCode(page: Page, code: string) {
  await button(page, 'Taper le code').click();
  await expect(page.getByLabel('Code-barres', { exact: true }).and(page.locator('input'))).toBeFocused();
  await page.locator('input[inputmode=numeric]').fill(code);
  await button(page, 'Chercher').click();
}

test('P1 caméra refusée ou absente : la phrase, et les deux autres voies', async ({ page }) => {
  await openScanner(page);
  await expect(button(page, 'Prendre le code en photo')).toBeVisible();
  await expect(button(page, 'Taper le code')).toBeVisible();
  await checkScreen(page, 'scanner-refusee');
});

test('E3 le scanner est sombre d’un bord à l’autre ; « Retour » y est un rond blanc dont le chevron se voit', async ({ page }) => {
  await openScanner(page);
  const colours = await button(page, 'Retour').evaluate((back) => ({
    screen: getComputedStyle(back.closest('section')!).backgroundColor,
    title: getComputedStyle(back.nextElementSibling!).color,
    round: getComputedStyle(back, '::before').backgroundColor,
    chevron: getComputedStyle(back.querySelector('svg')!).color,
  }));
  const [ink, cream, white] = ['rgb(38, 34, 46)', 'rgb(250, 247, 242)', 'rgb(255, 255, 255)'];
  expect(colours).toEqual({ screen: ink, title: cream, round: white, chevron: ink });
});

test('E2 le scanner garde sa disposition : les commandes en bas, sous le pouce, sans filet sous la barre', async ({ page }) => {
  await openScanner(page);
  const { y, height } = (await button(page, 'Taper le code').boundingBox())!;
  expect(y + height).toBeGreaterThan(800); // l'écran en fait 844
  await expect(page.locator('section > header')).toHaveCSS('border-bottom-color', 'rgba(0, 0, 0, 0)');
});

test('P1 P2 une photo donne un code à 13, 12 ou 8 chiffres', async ({ page }) => {
  const asked = await simulateOff(page);
  await openScanner(page);
  for (const [printed, code] of [[SKYR, SKYR], ['036000291452', '0036000291452'], ['20123451', '20123451']] as const) {
    await photo(page, printed);
    await expect(panel(page)).toContainText(`Code ${code}`);
    await expect.poll(() => asked.at(-1)).toBe(code);
    await inPanel(page, 'Fermer').click();
  }
});

test('P1 une photo sans code le dit', async ({ page }) => {
  await openScanner(page);
  const buffer = await page.screenshot();
  await page.getByLabel('Photo du code').setInputFiles({ name: 'rien.png', mimeType: 'image/png', buffer });
  await expect(page.getByText('Aucun code lu sur cette photo.')).toBeVisible();
});

test('P2 un code tapé de travers se voit avant tout appel ; juste, il montre la fiche', async ({ page }) => {
  const asked = await simulateOff(page, { [SKYR]: 'Skyr nature' });
  await openScanner(page);
  await typeCode(page, '3017620422004');
  await expect(page.getByText("Ce code n'est pas complet ou contient une erreur.")).toBeVisible();
  expect(asked).toEqual([]);
  await checkScreen(page, 'scanner-taper');
  await page.locator('input[inputmode=numeric]').fill(SKYR);
  await page.keyboard.press('Enter');
  await expect(panel(page)).toContainText('Skyr nature');
  expect(asked).toEqual([SKYR]);
});

test('P1 J5 la quantité se règle ; l’entrée née au scanner reste celle de la feuille d’ajout', async ({ page }) => {
  await simulateOff(page, { [SKYR]: 'Skyr nature' });
  await openScanner(page);
  await typeCode(page, SKYR);
  const quantity = panel(page).getByRole('textbox', { name: 'Quantité' });
  await expect(panel(page)).toContainText('86 kcal'); // une part de 150 g
  await panel(page).getByRole('radio', { name: 'g', exact: true }).check({ force: true });
  await expect(quantity).toHaveValue('150');
  await quantity.fill('200');
  await expect(panel(page)).toContainText('114 kcal');
  await inPanel(page, 'Et un autre').click();
  await expect(panel(page)).toHaveCount(0);
  await button(page, 'Retour').click();
  await expect(button(page, /^1 aliment · 114.kcal$/)).toBeVisible();
});

test('P7 produit inconnu : créer garde le code, choisir rend la recherche, plus tard ajoute la ligne', async ({ page }) => {
  await simulateOff(page);
  await openScanner(page);
  await typeCode(page, UNKNOWN);
  await expect(panel(page)).toContainText("Produit inconnu d'Open Food Facts.");
  await checkScreen(page, 'scanner-inconnu');
  await inPanel(page, 'Créer').click();
  await expect(page.getByText(`Code-barres ${UNKNOWN}`)).toBeVisible();
  await button(page, 'Retour').click();
  await button(page, 'Code-barres').click();
  await typeCode(page, UNKNOWN);
  await inPanel(page, 'Choisir un aliment').click();
  await expect(page.getByRole('searchbox', { name: 'Chercher un aliment' })).toBeVisible();
  await button(page, 'Code-barres').click();
  await typeCode(page, UNKNOWN);
  await inPanel(page, 'Plus tard').click();
  await expect(page.getByRole('button', { name: new RegExp(`^Produit ${UNKNOWN}`) })).toBeVisible();
});

test('P2 P7 un code de magasin ne se cherche pas et ne se remet pas à plus tard', async ({ page }) => {
  const asked = await simulateOff(page);
  await openScanner(page);
  await typeCode(page, '2000000000008');
  await expect(panel(page)).toContainText('Ce code est propre au magasin.');
  await expect(inPanel(page, 'Créer')).toBeVisible();
  await expect(inPanel(page, 'Choisir un aliment')).toBeVisible();
  await expect(inPanel(page, 'Plus tard')).toHaveCount(0);
  expect(asked).toEqual([]);
});

test('P8 sans réseau, « Ajouter » note le code, valeurs à venir', async ({ page }) => {
  await simulateOff(page, {}, true);
  await openScanner(page);
  await typeCode(page, SKYR);
  await expect(panel(page)).toContainText('Pas de réseau. Produit noté, valeurs à venir.');
  await checkScreen(page, 'scanner-hors-reseau');
  await inPanel(page, 'Ajouter').click();
  await expect(page.getByRole('button', { name: new RegExp(`^Produit ${SKYR}`) })).toBeVisible();
});

test('J13 le produit lu remplace l’aliment de la ligne, qui garde son poids', async ({ page }) => {
  await simulateOff(page, { [SKYR]: 'Skyr nature' });
  const seed = async (db: Db) => {
    const entryId = await createEntry(db, { day: DAY, time: '12:30' });
    const rice = (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = '9104'"))!;
    const lineId = await addFood(db, entryId, rice.id, { quantity: 180, unit_label: 'g', unit_amount: 1 });
    const layers = [
      { id: 1, kind: 'screen', screen: { name: 'entry', entryId } },
      { id: 2, kind: 'sheet', sheet: { name: 'add', entryId, replaceLineId: lineId } },
      { id: 3, kind: 'screen', screen: { name: 'scanner', entryId, replaceLineId: lineId } },
    ];
    await writeState(db, 'draft.decor', { value: 0, layers, day: DAY, leftOn: DAY });
  };
  await openApp(page, { now: `${DAY}T13:00`, seed });
  await typeCode(page, SKYR);
  await expect(panel(page)).toContainText('Skyr nature');
  await expect(inPanel(page, 'Et un autre')).toHaveCount(0);
  await inPanel(page, 'Remplacer').click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Skyr nature' })).toContainText('180 g');
  await expect(page.getByRole('textbox', { name: 'Quantité' })).toHaveValue('180');
});

test.describe('installée', () => {
  test.use({ serviceWorkers: 'allow' });

  test('P1 règle 6 réseau coupé, le lecteur vient de l’appli ; il ne se charge qu’à l’ouverture du scanner', async ({ page }) => {
    await simulateOff(page, {}, true);
    await openApp(page, { now: `${DAY}T12:30`, seed: async () => {} });
    const loaded: string[] = [];
    page.on('response', (response) => loaded.push(response.url()));
    await page.evaluate(async () => void (await navigator.serviceWorker.ready));
    await page.reload();
    await expect(plus(page)).toBeVisible();
    expect(loaded.filter((url) => url.includes('zxing'))).toEqual([]);
    await page.context().setOffline(true);
    await plus(page).click();
    await button(page, 'Code-barres').click();
    await photo(page, SKYR);
    await expect(panel(page)).toContainText('Pas de réseau. Produit noté, valeurs à venir.');
    expect(loaded.filter((url) => url.includes('zxing_reader')).length).toBeGreaterThan(0);
  });
});

test('P3 P5 un produit déjà lu se retrouve sans appel ; ses kilojoules se corrigent sur la fiche', async ({ page }) => {
  const asked = await simulateOff(page);
  const seed = async (db: Db) => {
    await db.run(
      `INSERT INTO food (source, source_code, name, brand, kcal, protein, carbs, fat, quality_note, parts_at)
       VALUES ('off', ?, 'Barre', 'Marque test', 1046, 10, 30, 10, 'kcal semble être en kJ', '2026-12-20T12:00:00Z')`,
      [SKYR],
    );
  };
  await openApp(page, { now: `${DAY}T12:30`, seed });
  await plus(page).click();
  await button(page, 'Code-barres').click();
  await typeCode(page, SKYR);
  await expect(panel(page)).toContainText('valeurs douteuses');
  await expect(panel(page)).toContainText(/ce sont sans doute des kilojoules : 250.kcal/);
  await checkScreen(page, 'scanner-douteux');
  await inPanel(page, 'Corriger').click();
  await expect(panel(page)).not.toContainText('valeurs douteuses');
  await expect(panel(page)).toContainText('250 kcal');
  await expect(panel(page).getByRole('radio', { name: 'g', exact: true })).toBeChecked(); // « 100 » ne va pas sans son unité
  expect(asked).toEqual([]);
});
