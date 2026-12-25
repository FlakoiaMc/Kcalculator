/** Ajouter, résultats, repas, scanner : les écrans pleins, à regarder. npm run planche -- lot5 */
import { expect, test, type Page } from '@playwright/test';
import { openApp, plus } from './app.ts';
import { month, plate, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
test.beforeEach(async ({ page }) => {
  test.setTimeout(60_000);
  await openApp(page, { now: `${TODAY}T14:10`, seed: month });
});
const add = (page: Page) => plus(page).click();

test('A11 un résultat dit son état une fois à l’œil, et son nom entier à VoiceOver', async ({ page }) => {
  await add(page);
  await checkScreen(page, 'lot5-ajouter');
  await search(page).fill('riz');
  const rice = page.getByRole('dialog').getByRole('button', { name: /^Riz blanc, cuit, sans sel ajouté/ });
  // Ce que l'œil voit : sans les textes réduits à un pixel pour VoiceOver.
  const seen = () => rice.evaluate((el) =>
    [...el.querySelectorAll('span')]
      .filter((span) => !span.children.length && span.getBoundingClientRect().width > 1)
      .map((span) => span.textContent!.trim())
      .join(' '),
  );
  await expect.poll(seen).toMatch(/^\P{L}*Riz blanc cuit sans sel ajouté \d/u); // son dessin d'abord
  await expect(button(page, 'Plus : Riz blanc, cuit, sans sel ajouté')).toBeVisible();
  await checkScreen(page, 'lot5-resultats');
  await search(page).fill('poulet');
  await page.waitForTimeout(500);
  await checkScreen(page, 'lot5-resultats-2');
});

test('J3 A11 un repas : sa photo, ma part sur toute la largeur, ses lignes sans état en double', async ({ page }) => {
  await plate(page);
  await button(page, /^Poulet, riz/).first().click();
  await expect(page.getByText('Ma part', { exact: true })).toBeVisible();
  await checkScreen(page, 'lot5-repas');
  await page.getByRole('button', { name: /^Riz blanc, cuit, sans sel ajouté/ }).click();
  await page.waitForTimeout(500);
  await checkScreen(page, 'lot5-ligne');
});

test('P1 sans caméra, le scanner garde son cadre et dit où la rendre', async ({ page }) => {
  await add(page);
  await button(page, 'Code-barres').click();
  await expect(page.getByText("Pas d'accès à la caméra.")).toBeVisible();
  await expect(page.getByText(/Réglages de l'iPhone/)).toBeVisible();
  await checkScreen(page, 'lot5-scanner');
});
