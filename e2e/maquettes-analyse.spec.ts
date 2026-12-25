/** Analyse face à ses maquettes (partie 6) : une semaine méditerranéenne, ses photos et la bibliothèque. Les chiffres des maquettes sont des exemples. */
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';
import { decor, mockPictures, notch, shoot, today } from './maquette.ts';
import { eatWeek, living, WEEKS } from './semaines.ts';

test.use({ viewport: { width: 390, height: 844 } });

async function open(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, {
    now: decor.maintenant,
    library: true,
    seed: living(WEEKS.mediterranean, today, async (db) => {
      await eatWeek(db, WEEKS.vegetarian, today, 7);
      await db.run("UPDATE entry SET from_recipe = 'mealdb:53067' WHERE id = (SELECT id FROM entry WHERE day < ? ORDER BY day DESC, time DESC LIMIT 1)", [today]);
    }),
  });
  await mockPictures(page);
  await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('kcal-recettes')).keys()).length)).toBe(26);
  await page.getByRole('navigation').getByRole('button', { name: 'Analyse' }).click();
  await notch(page);
}
/** Les photos sont là et dessinées : `plates` assiettes au moins. */
async function settled(page: Page, plates: number): Promise<void> {
  await expect.poll(() => page.locator('[class*=plate] > img').count()).toBeGreaterThanOrEqual(plates);
  await page.evaluate(async () => {
    await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
    await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
  });
}

test('S16 Analyse : le style, les protéines, les trois curseurs', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('heading', { name: 'Méditerranéen, côté poisson' })).toBeVisible();
  await settled(page, 1);
  await shoot(page, 'Analyse');
});

test('S22 Analyse-reperes : deux pistes et neuf repères', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /Voir les repères$/ }).click();
  await expect(page.getByRole('heading', { name: 'Deux pistes pour la suite' })).toBeVisible();
  await settled(page, 1);
  await shoot(page, 'Analyse-reperes');
});
