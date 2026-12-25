/** Les résultats et les filtres des recettes, sous le nom de leur maquette (partie 6, « Contrôle d'image »). Les recettes sont celles de bibliotheque.ts. */
import { expect, test, type Page } from '@playwright/test';
import { openDay, shoot } from './maquette.ts';

test.use({ viewport: { width: 390, height: 844 } });

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Filtres' });

/** L'onglet, puis la feuille : « Low FODMAP strict » et 40 min, comme sur la maquette. */
async function openFilters(page: Page): Promise<void> {
  await openDay(page, undefined, { library: true });
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Filtres' }).first().click();
  await sheet(page).getByRole('switch', { name: 'Low FODMAP strict' }).click();
  await sheet(page).getByRole('radio', { name: '40 min' }).click();
}

test('R20 Filtres : « Low FODMAP strict », 40 min et ce qui reste du jour', async ({ page }) => {
  await openFilters(page);
  await sheet(page).getByRole('switch', { name: "Tient dans ce qu'il me reste" }).click();
  await expect(sheet(page).getByText('920 kcal au plus par portion')).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: 'Voir 3 recettes' })).toBeVisible();
  await expect(sheet(page).locator('img')).toHaveCount(4);
  await shoot(page, 'Filtres');
});

test('R21 Recherche : deux puces, le compte, le tri et les cartes', async ({ page }) => {
  await openFilters(page);
  await sheet(page).getByRole('button', { name: 'Voir 3 recettes' }).click();
  const screen = page.getByRole('region', { name: 'Recettes' });
  await screen.getByRole('button', { name: /^Trier/ }).click();
  await page.getByRole('dialog', { name: 'Trier' }).getByRole('button', { name: 'Par calories' }).click();
  await expect(screen.getByRole('button', { name: /^Enlever le filtre/ })).toHaveText(['Low FODMAP', '40 min au plus']);
  await expect(screen.getByRole('listitem').filter({ has: page.locator('img') })).toHaveCount(3);
  await shoot(page, 'Recherche');
});
