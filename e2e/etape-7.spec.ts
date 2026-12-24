import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';

/**
 * Recette de l'étape 7 (PRD, parties 9 et 17), par l'écran seul, avec le vrai pack et le réseau coupé : vingt codes et vingt
 * noms. Les témoins viennent des produits français les plus scannés de l'export, relevés sans passer par le pack.
 */
test.use({ serviceWorkers: 'allow' });

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const sheet = (page: Page) => page.getByRole('dialog');

/** Code, un mot du nom, calories pour 100 g ou 100 ml. */
const CODES: [string, RegExp, number][] = [
  ['3274080005003', /Cristaline/, 0], ['7622210449283', /Prince/, 467], ['3760049798609', /seigle/, 297],
  ['3760049790214', /Pain De Mie/i, 268], ['3329770077003', /Skyr/, 57], ['3168930163480', /Gazpacho/, 40],
  ['3046920029759', /chocolate/, 592], ['3327272107969', /Peanut/, 610], ['3168930010265', /cruesly/i, 462],
  ['7300400481588', /Wasa/, 333], ['80177173', /Nutella/, 539], ['3017620422003', /Nutella/, 539],
  ['3046920022606', /Excellence/, 584], ['3480341000674', /Carré Frais/, 84], ['3029330022428', /Maxi Tranches/, 264],
  ['8052575090230', /Nocciolata/, 544], ['5449000214911', /Coca-Cola/, 42], ['20005733', /Noix/, 712],
  ['3229820019307', /Flocons d.avoine/, 362], ['7311070032611', /KRISPROLLS/i, 400],
];
/** Ce qu'on tape, ce qui doit sortir. */
const NAMES: [string, RegExp][] = [
  ['skyr yoplait', /Skyr.*Yoplait/s], ['nutella', /Nutella.*Ferrero/s], ['gazpacho alvalle', /Gazpacho.*Alvall/is],
  ['prince chocolat', /Prince.*Chocolat/s], ['cristaline', /Cristaline/], ['wasa fibres', /Wasa fibres/i],
  ['excellence 85 cacao', /Excellence 85/i], ['cruesly noix', /cruesly.*noix/is], ['krisprolls complets', /krisprolls complets/i],
  ['nocciolata', /Nocciolata/], ['pesto genovese barilla', /pesto.*genovese/is], ['flocons avoine bjorg', /avoine.*Bjorg/is],
  ['lentilles corail fleury michon', /Lentilles Corail.*Fleury/s], ['cerneaux noix alesto', /Cerneaux de Noix/i],
  ['chips lentilles vico', /Chips de lentilles/i], ['carré frais', /Carré Frais/i], ['amandes décortiquées', /Amandes décortiquées/i],
  ['pain mie boulangere', /Pain de mie/i], ['coca cola original', /Coca-Cola/i], ['gerble pomme noisette', /Pomme Noisette/i],
];

/** Ouverte une fois avec du réseau, l'appli a son pack ; puis plus rien ne passe. */
async function offline(page: Page) {
  test.setTimeout(90_000);
  await openApp(page, { now: '2026-12-24T12:30', seed: async () => {}, pack: true });
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByText(/produits hors ligne/)).toContainText(/\d\d.\d{3}\s*produits hors ligne/, { timeout: 30_000 });
  await page.getByRole('navigation').getByRole('button', { name: 'Accueil' }).click();
  await page.evaluate(async () => void (await navigator.serviceWorker.ready)); // toute l'appli est en cache
  await page.context().setOffline(true);
}

test('étape 7 réseau coupé, vingt codes jamais scannés sont reconnus, avec leurs calories', async ({ page }) => {
  await offline(page);
  await button(page, 'Ajouter').click();
  await button(page, 'Code-barres').click();
  await button(page, 'Taper le code').click();
  const code = page.locator('input[inputmode=numeric]');
  const product = page.getByRole('dialog', { name: 'Produit' });
  for (const [digits, name, kcal] of CODES) {
    if (!(await code.isVisible())) await button(page, 'Taper le code').click();
    await code.fill(digits);
    await button(page, 'Chercher').click();
    await expect(product, digits).toContainText(name);
    // La fiche montre une part si l'emballage en a une, sinon 100 g ou 100 ml.
    const [, part] = (await product.textContent())!.match(/part \((\d+(?:,\d)?)/) ?? [];
    const shown = Math.round((kcal * Number((part ?? '100').replace(',', '.'))) / 100);
    await expect(product, digits).toContainText(new RegExp(`(^|\\D)${shown}\\s*kcal`));
    await product.getByRole('button', { name: 'Fermer' }).click();
  }
});

test('étape 7 réseau coupé, vingt noms sont retrouvés ; un produit s’ajoute et compte', async ({ page }) => {
  await offline(page);
  await button(page, 'Ajouter').click();
  for (const [typed, found] of NAMES) {
    await search(page).fill(typed);
    await expect(sheet(page).getByRole('listitem').filter({ hasText: found }).first(), typed).toBeVisible();
  }
  await search(page).fill('nutella');
  const nutella = sheet(page).getByRole('listitem').filter({ hasText: /Nutella/ }).first();
  await nutella.getByRole('button', { name: /^Ajouter/ }).click();
  await button(page, 'Terminé').click();
  const card = page.getByRole('main').getByRole('button', { name: /^Nutella/ });
  await expect(card).toBeVisible();
  await expect(card, 'une part ou 100 g de Nutella, jamais « ? »').toContainText(/[1-9]\d*\s*kcal/);
});
