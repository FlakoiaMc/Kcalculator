import { expect, test, type Page } from '@playwright/test';
import { skipWelcome } from './app.ts';
import { checkScreen } from './ecran.ts';
import { publish } from './publication.ts';

test.use({ serviceWorkers: 'allow' });
test.beforeEach(({ context }) => skipWelcome(context));

const add = (page: Page) => page.getByRole('button', { name: 'Ajouter', exact: true });
const banner = (page: Page) => page.getByText('Nouvelle version prête.');
const reload = (page: Page) => page.getByRole('button', { name: 'Recharger' });
/** L'appli revient au premier plan. */
const comeBack = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));

/** Installée, puis une version de plus en ligne. */
async function outdated(page: Page) {
  const site = await publish();
  await page.goto(site.url);
  await expect(add(page)).toBeVisible();
  await page.evaluate(async () => void (await navigator.serviceWorker.ready));
  await site.update();
  return site;
}

test('D11 au retour au premier plan, la nouvelle version se propose ; « Recharger » l’ouvre, dès la première visite', async ({ page }) => {
  const site = await outdated(page);
  await expect(banner(page)).toHaveCount(0);
  await comeBack(page);
  await expect(banner(page)).toBeVisible();
  await expect(page).toHaveTitle('KCalculator');
  await reload(page).click();
  await expect(page).toHaveTitle('Version 2');
  await expect(add(page)).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
  site.cut();
});

test('D11 au lancement, la nouvelle version se cherche, puis attend d’une ouverture à l’autre', async ({ page }) => {
  const site = await outdated(page);
  await page.reload();
  await expect(banner(page)).toBeVisible();
  site.cut();
  await page.reload();
  await expect(page).toHaveTitle('KCalculator');
  await expect(banner(page)).toBeVisible();
  await reload(page).click();
  await expect(page).toHaveTitle('Version 2');
});

test('D11 le bandeau ne recouvre ni le + ni les onglets, et une feuille le couvre', async ({ page }) => {
  const site = await outdated(page);
  await comeBack(page);
  await expect(reload(page)).toBeVisible();
  const { y, height } = (await reload(page).boundingBox())!;
  for (const other of [add(page), page.getByRole('navigation', { name: 'Onglets' })])
    expect(y + height).toBeLessThan((await other.boundingBox())!.y);
  await checkScreen(page, 'accueil-nouvelle-version');

  await add(page).click();
  await expect(page.getByLabel('Chercher un aliment')).toBeVisible();
  await expect(reload(page)).toHaveCount(0); // hors d'atteinte, sous la feuille
  site.cut();
});

test('D11 sans réseau, chercher une nouvelle version ne dit rien', async ({ page }) => {
  const site = await outdated(page);
  site.cut();
  await comeBack(page);
  await page.waitForTimeout(500);
  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByText('Quelque chose n’a pas marché')).toHaveCount(0);
  await expect(page.getByText('Écran :')).toHaveCount(0);
});
