import { expect, test, type Page } from '@playwright/test';
import { capture, openApp } from './app.ts';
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

/** L'écran entier, sans défilement : la fenêtre prend la hauteur du contenu. En clair et en sombre. */
async function whole(page: Page, nom: string, tall = true): Promise<void> {
  const size = page.viewportSize()!;
  await page.waitForTimeout(900); // les anneaux se remplissent
  if (tall) {
    const more = await page.evaluate(() =>
      Math.max(0, ...[...document.querySelectorAll('#root *')]
        .filter((el) => !el.closest('[inert]') && /auto|scroll/.test(getComputedStyle(el).overflowY))
        .map((el) => el.scrollHeight - el.clientHeight)),
    );
    await page.setViewportSize({ width: size.width, height: Math.min(3400, size.height + more) });
    await page.waitForTimeout(300);
  }
  await capture(page, `visuel-${nom}`);
  await page.setViewportSize(size);
}
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
const full = async (page: Page) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: month });
  await plate(page);
  await expect(button(page, /^\d+ jours d'affilée$/)).toBeVisible();
};
const back = (page: Page) => button(page, 'Retour').last().click();

test('visuels : repas avec et sans photo, ligne ouverte, menus', async ({ page }) => {
  await full(page);
  await whole(page, 'accueil-entier');
  await button(page, /^Poulet, riz/).first().click();
  await whole(page, 'repas-photo');
  await page.getByRole('button', { name: /^Riz blanc/ }).first().click();
  await whole(page, 'repas-ligne');
  await back(page);
  await page.getByRole('main').getByRole('button', { name: /^Lait/ }).first().click();
  await whole(page, 'repas-sans-photo');
  await back(page);
  await button(page, /^Plus : Déjeuner/).first().click();
  await whole(page, 'menu', false);
});

test('visuels : ajout, recherche, sport, score', async ({ page }) => {
  await full(page);
  await page.getByRole('main').locator('> button[aria-label=Ajouter]').click();
  await whole(page, 'ajout', false);
  await page.getByRole('searchbox').fill('riz');
  await page.waitForTimeout(500);
  await whole(page, 'recherche', false);
  await page.getByRole('searchbox').fill('');
  await button(page, 'Sport').click();
  await whole(page, 'sport', false);
  await button(page, /^Course à pied/).first().click();
  await whole(page, 'sport-course', false);
});

test('visuels : scanner et score', async ({ page }) => {
  await full(page);
  await button(page, 'Page suivante : Fibres, sucres et sel').click();
  await button(page, /^Score/).first().click();
  await whole(page, 'score', false);
  await page.reload();
  await page.getByRole('main').locator('> button[aria-label=Ajouter]').click();
  await button(page, 'Code-barres').click();
  await whole(page, 'scanner', false);
});

test('visuels : progrès, pesées, jalons, photos', async ({ page }) => {
  await full(page);
  await tab(page, 'Progrès');
  await whole(page, 'progres');
  await page.getByRole('button', { name: /[Jj]alons/ }).first().click();
  await whole(page, 'jalons');
  await back(page);
  await button(page, /^(Visé|Choisir un poids visé)/).first().click();
  await whole(page, 'pesees');
});

test('visuels : réglages, cibles, setups, estimation', async ({ page }) => {
  await full(page);
  await tab(page, 'Réglages');
  await whole(page, 'reglages');
  await page.getByRole('button', { name: /^Mon objectif/ }).first().click();
  await whole(page, 'setups');
  await back(page);
  await page.getByRole('button', { name: /^Cibles/ }).first().click();
  await whole(page, 'cibles');
  await page.getByRole('button', { name: 'Estimer mes calories' }).click();
  await whole(page, 'estimation');
});

test('visuels : premier lancement', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, welcome: true, storage: 'indexeddb' });
  await whole(page, 'bienvenue-1', false);
  await button(page, 'Continuer').click();
  await page.getByRole('radio', { name: 'Homme', exact: true }).check();
  await whole(page, 'bienvenue-2', false);
});

test('visuels : premier jour, rien de noté', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T14:10`, seed: async () => {} });
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await whole(page, 'vide-accueil', false);
  await tab(page, 'Progrès');
  await whole(page, 'vide-progres');
});
