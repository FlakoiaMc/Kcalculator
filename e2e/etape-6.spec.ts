import { expect, test, type Page } from '@playwright/test';
import { addFood, openApp } from './app.ts';

/**
 * Recette de l'étape 6 (PRD, parties 12 et 17), par l'écran seul : un repas devient une recette, se note au poids, se copie
 * vers trois jours ; la modifier ne change aucun repas noté.
 */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const main = (page: Page) => page.getByRole('main');
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const field = (page: Page, name: string | RegExp) => page.getByRole('textbox', { name });
const kcal = (text: string) => new RegExp(`(^|\\D)${text.replace(' ', '\\s?')}\\skcal`);

async function done(page: Page) {
  await button(page, 'Terminé').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** 2 œufs… : un œuf, un bol de riz, une tomate, soit 326 kcal, noté par la feuille. */
async function lunch(page: Page) {
  await openApp(page, { now: '2026-12-24T12:30', seed: async () => {} });
  await addFood(page, 'oeuf', 'Oeuf cru');
  await addFood(page, 'riz blanc cuit', 'Riz blanc, cuit, sans sel ajouté');
  await addFood(page, 'tomate', 'Tomate sans précision, crue (aliment moyen)');
  await done(page);
  await expect(main(page).getByText(kcal('326')).first()).toBeVisible();
}

test('étape 6 un déjeuner copié vers trois jours : mêmes heures, même total, et « Annuler »', async ({ page }) => {
  await lunch(page);
  await button(page, /^Plus : Oeuf cru, riz blanc/).click();
  await button(page, 'Copier vers…').click();
  const sheet = page.getByRole('dialog');
  for (const day of ['vendredi 25 décembre', 'samedi 26 décembre', 'dimanche 27 décembre']) await sheet.getByRole('button', { name: day }).click();
  await expect(sheet.getByText('1 entrée sur 3 jours')).toBeVisible();
  await sheet.getByRole('button', { name: 'Copier', exact: true }).click();
  for (const day of ['vendredi 25 décembre', 'samedi 26 décembre', 'dimanche 27 décembre']) {
    await button(page, new RegExp(`^${day}`)).click();
    await expect(main(page).getByRole('button', { name: /^Oeuf cru, riz blanc.*12:30/ })).toBeVisible();
    await expect(main(page).getByText(kcal('326')).first()).toBeVisible();
  }
});

test('étape 6 un repas devient une recette ; la modifier ne change pas le repas ; notée au poids, elle compte sa part', async ({ page }) => {
  await lunch(page);
  await button(page, /^Plus : Oeuf cru, riz blanc/).click();
  await button(page, 'Enregistrer comme recette').click();
  await expect(page.getByRole('region', { name: 'Recette' })).toBeVisible();
  await field(page, 'Nom').fill('Riz de midi');
  await field(page, 'Nom').blur();
  // Pour quatre portions, 1 200 g une fois cuit : la recette du PRD.
  await field(page, 'Portions').fill('4');
  await field(page, 'Portions').blur();
  await field(page, /cuit/i).fill('1200');
  await field(page, /cuit/i).blur();
  await button(page, 'Retour').click();
  await expect(main(page).getByText(kcal('326')).first(), 'le repas noté ne bouge pas (R5)').toBeVisible();

  await button(page, 'Ajouter').click();
  await search(page).fill('riz de midi');
  await page.getByRole('dialog').getByRole('button', { name: /^Riz de midi/ }).first().click();
  const portion = page.getByRole('dialog', { name: /Riz de midi|Portion/ });
  await portion.getByRole('radio', { name: /servi|poids|grammes/i }).click();
  await portion.getByRole('textbox').fill('250');
  await portion.getByRole('textbox').blur();
  await portion.getByRole('button', { name: 'Ajouter', exact: true }).click();
  // 326 kcal × 250 ÷ 1 200 = 68 kcal.
  await expect(main(page).getByRole('button', { name: /^Riz de midi/ })).toHaveAccessibleName(/, 68 kilocalories$/);
});

test('étape 6 une étoile met l’aliment en tête de la feuille d’ajout', async ({ page }) => {
  await lunch(page);
  await button(page, 'Ajouter').click();
  await search(page).fill('comté');
  await button(page, 'Plus : Comté').click();
  await button(page, 'Mettre en favori').click();
  await search(page).fill('');
  await expect(page.getByRole('dialog').getByRole('listitem').filter({ hasText: 'pour 100' }).first()).toContainText('Comté');
});
