/** L'onglet Recettes face à ses deux maquettes : une seule page, en haut puis défilée. Voir maquettes.spec.ts. */
import { expect, test, type Page } from '@playwright/test';
import { openDay, shoot } from './maquette.ts';

test.use({ viewport: { width: 390, height: 844 } });

/** L'onglet, ses recettes et leurs photos arrivées. */
async function openTab(page: Page): Promise<void> {
  await openDay(page, undefined, { library: true });
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await expect(page.getByRole('heading', { name: 'De saison en décembre' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Protéiné', exact: true }).locator('img')).toBeVisible();
  await expect.poll(() => page.evaluate(() => [...document.images].every((image) => image.complete && image.naturalWidth > 0))).toBe(true);
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())));
}

test('R7 Recettes : la recherche, le frigo, la saison', async ({ page }) => {
  await openTab(page);
  await shoot(page, 'Recettes');
});

test('R7 Recettes-envies : défilée, la recherche reste en haut, au-dessus des huit envies', async ({ page }) => {
  await openTab(page);
  await page.evaluate(() => {
    const title = [...document.querySelectorAll('main h2')].find((one) => one.textContent === 'Selon ton envie')!;
    document.querySelector('main [data-scroll]')!.scrollTop += title.getBoundingClientRect().top - 116;
  });
  await expect(page.getByRole('button', { name: 'Plat, ingrédient, envie' })).toBeInViewport({ ratio: 1 });
  await shoot(page, 'Recettes-envies');
});
