import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';
import { month, plate, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** Les écrans pleins, comme après un mois d'usage : ce que l'utilisateur voit vraiment. Captures : npm run planche -- visuel */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

test('visuels : l’accueil d’un jour plein, et ses trois pages', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: month });
  await plate(page);
  await expect(button(page, /^\d+ jours d'affilée$/)).toBeVisible();
  await expect(page.getByRole('main').locator('img')).toBeVisible();
  await checkScreen(page, 'visuel-accueil');
  await button(page, 'Page suivante : Fibres, sucres et sel').click();
  await expect(button(page, 'Page suivante : Sport et eau')).toBeVisible();
  await checkScreen(page, 'visuel-accueil-2');
  await button(page, 'Page suivante : Sport et eau').click();
  await expect(button(page, 'Page suivante : Calories et macros')).toBeVisible();
  await checkScreen(page, 'visuel-accueil-3');
});
