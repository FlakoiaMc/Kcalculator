/** Un repas ouvert, face à ses maquettes : la moussaka du décor, ses huit aliments, puis des lasagnes notées telles quelles (partie 6). */
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood } from '../src/db/journal.ts';
import { saveParts } from '../src/db/parts.ts';
import { saveProduct } from '../src/db/products.ts';
import { readProduct } from '../src/off/product.ts';
import { notch, openDay, shoot, today } from './maquette.ts';
import { LASAGNE, offProduct } from './off.ts';

test.use({ viewport: { width: 390, height: 844 } });

/** Les photos de TheMealDB ne sont que sur le PC : ailleurs, les dessins les remplacent. */
const pictured = existsSync('doc/specs/v2/maquettes/images/aliments/boeuf-hache.webp');

const meal = (page: Page) => page.getByRole('region', { name: 'Repas', exact: true });
async function open(page: Page, name: string): Promise<void> {
  await notch(page, 14);
  // La largeur que l'appli donne à l'heure sur iPhone (Meal.module.css).
  await page.addStyleTag({ content: 'input[type=time] { width: calc(4.6ch + 28px) !important; }' });
  await page.getByRole('main').getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(meal(page).getByRole('group', { name: 'Total du repas' })).toBeVisible();
  if (!pictured) return;
  await expect(meal(page).locator('img').first()).toBeVisible();
  for (const food of await meal(page).getByRole('list', { name: 'Aliments' }).getByRole('listitem').all())
    await expect(food.locator('img'), 'chaque aliment a son image').toBeVisible();
}

test('J35 J36 Repas : l’assiette, le nom, les calories, ma part et les premiers aliments', async ({ page }) => {
  await openDay(page, 'soir noté');
  await open(page, 'Moussaka');
  await shoot(page, 'Repas');
});

test('J35 Repas-aliments : « 8 aliments » amène la liste sous la barre, qui dit le nom et les calories', async ({ page }) => {
  await openDay(page, 'soir noté');
  await open(page, 'Moussaka');
  await meal(page).getByRole('button', { name: '8 aliments' }).click();
  await expect(meal(page).getByRole('button', { name: 'Plus : Repas' })).toBeHidden();
  await shoot(page, 'Repas-aliments');
});

/** Une barquette de 300 g dont la liste d'ingrédients ne suffit pas. */
async function lasagnes(db: Db): Promise<void> {
  const foodId = await saveProduct(db, readProduct({ status: 'success', product: offProduct(LASAGNE) }, LASAGNE)!);
  await saveParts(db, foodId, []);
  const entryId = 10; // un pastel beurre, comme sur la maquette
  await db.run("INSERT INTO entry (id, day, time, meal) VALUES (?, ?, '19:30', 'dinner')", [entryId, today]);
  await addFood(db, entryId, foodId, { quantity: 1, unit_label: 'part (300 g)', unit_amount: 300 });
}

test('A20 Tel-quel : des lasagnes en une ligne, leur part, et de quoi en faire un groupe', async ({ page }) => {
  await openDay(page, undefined, { also: lasagnes });
  await open(page, 'Lasagnes');
  await shoot(page, 'Tel-quel');
});
