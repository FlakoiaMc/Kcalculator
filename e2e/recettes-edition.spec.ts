import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { logRecipe, addRecipeFood, createRecipe, type RecipePatch } from '../src/db/recipes.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';
import { mockPictures } from './maquette.ts';

/** Modifier une recette : ses minutes, sa photo, ses images (R12, R13). Le reste de l'écran est dans recette-fiche.spec.ts. */
const DAY = '2026-12-25';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const photo = (page: Page) => page.getByRole('region', { name: 'Recette' }).locator('img[src^="blob:"]:not([src*="#"])');
const images = (page: Page) => page.getByRole('region', { name: 'Recette' }).locator('img[src*="themealdb.com/images/ingredients/"]');

/** Riz, saumon et courgette, ouverts sur leur écran. */
async function openRecipe(page: Page, more: RecipePatch = {}, options: { photos?: Record<string, Buffer>; logged?: boolean } = {}) {
  const seed = async (db: Db) => {
    const recipeId = await createRecipe(db, { name: 'Riz au saumon', yield_portions: 2, ...more });
    for (const [code, grams] of [['9104', 300], ['26036', 200], ['20020', 150]] as const) {
      const food = await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]);
      if (food) await addRecipeFood(db, recipeId, food.id, { quantity: grams, unit_label: 'g', unit_amount: 1 });
    }
    if (options.logged) await logRecipe(db, recipeId, { day: DAY, time: '12:30', portions: 1 });
    await writeState(db, 'draft.decor', { value: 0, layers: [{ id: 1, kind: 'screen', screen: { name: 'recipe', recipeId } }], day: DAY, leftOn: DAY });
  };
  await openApp(page, { now: `${DAY}T13:05`, seed, ...(options.photos && { photos: options.photos }) });
  await mockPictures(page);
  await expect(field(page, 'Nom')).toHaveValue(more.name ?? 'Riz au saumon');
}
/** Une photo d'un seul rond, dessinée ici. */
const drawn = async (page: Page) =>
  Buffer.from(
    await page.evaluate(() => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 700 });
      const pen = canvas.getContext('2d')!;
      pen.fillRect(0, 0, 900, 700);
      pen.fillStyle = '#e8a13c';
      pen.arc(450, 350, 280, 0, 7);
      pen.fill();
      return canvas.toDataURL('image/jpeg').split(',')[1]!;
    }),
    'base64',
  );
async function take(page: Page, name: string) {
  const buffer = await drawn(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()]);
  await chooser.setFiles({ name: 'plat.jpg', mimeType: 'image/jpeg', buffer });
}
const reopen = async (page: Page) => {
  await page.waitForTimeout(600);
  await page.reload();
};

test('R12 les minutes se notent, facultatives : vidées, elles sont inconnues, jamais zéro', async ({ page }) => {
  await openRecipe(page);
  await expect(field(page, 'Temps')).toHaveValue('');
  await expect(field(page, 'Temps')).toHaveAttribute('placeholder', '?');
  await field(page, 'Temps').fill('35');
  await reopen(page);
  await expect(field(page, 'Temps')).toHaveValue('35');
  await field(page, 'Temps').fill('');
  await field(page, 'Temps').blur();
  await reopen(page);
  await expect(field(page, 'Temps')).toHaveValue('');
});

test('A19 sans photo, la recette montre les images de ses aliments, et non leurs dessins', async ({ page }) => {
  await openRecipe(page);
  await expect(images(page).first()).toBeVisible();
  await checkScreen(page, 'recettes-edition');
});

test('R13 D12 une photo s’ajoute, se remplace, se retire, et « Annuler » la rend', async ({ page }) => {
  await openRecipe(page);
  await take(page, 'Ajouter une photo');
  await expect(photo(page)).toBeVisible();
  await expect(button(page, 'Ajouter une photo')).toHaveCount(0);
  await checkScreen(page, 'recettes-edition-photo');
  const first = await photo(page).getAttribute('src');
  await take(page, 'Remplacer la photo');
  await expect(photo(page)).not.toHaveAttribute('src', first!);
  await reopen(page); // gardée, le ménage du lancement compris
  await expect(photo(page)).toBeVisible();
  await button(page, 'Retirer la photo').click();
  await expect(photo(page)).toHaveCount(0);
  await expect(button(page, 'Ajouter une photo')).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(photo(page)).toBeVisible();
});

test('D12 un fichier qui n’est pas une image se dit, et rien ne change', async ({ page }) => {
  await openRecipe(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Ajouter une photo').click()]);
  await chooser.setFiles({ name: 'plat.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('rien') });
  await expect(page.getByText("Cette image ne s'ouvre pas. Choisis-en une autre.")).toBeVisible();
  await expect(button(page, 'Ajouter une photo')).toBeEnabled();
});

test('D12 une photo perdue laisse place aux aliments', async ({ page }) => {
  await openRecipe(page, { photo_file: 'perdue.jpg' });
  await expect(images(page).first()).toBeVisible();
  await expect(button(page, 'Remplacer la photo')).toBeVisible();
});

test('R5 supprimée, puis rendue par « Annuler », la recette a tout ; le repas noté ne bouge pas', async ({ page }) => {
  await openRecipe(page, { minutes: 35, source: 'link', source_ref: 'https://exemple.fr/riz' }, { logged: true });
  const kcal = /^Riz au saumon.*\d+ kilocalories$/;
  await button(page, 'Retour').click();
  const before = await page.getByRole('button', { name: kcal }).getAttribute('aria-label');
  await reopen(page);
  await button(page, 'Supprimer la recette').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByRole('button', { name: kcal })).toHaveAccessibleName(before!);
  await button(page, 'Annuler').click();
  await button(page, 'Ajouter').click();
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill('riz au saumon');
  await button(page, 'Plus : Riz au saumon').click();
  await button(page, 'Modifier la recette').click();
  await expect(field(page, 'Temps')).toHaveValue('35');
  await expect(field(page, 'Portions')).toHaveValue('2');
});
