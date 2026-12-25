/** La feuille « Ajouter » face à ses maquettes (partie 6) : le champ vide, puis « moussaka ». */
import { expect, test } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { loadLibrary, plus } from './app.ts';
import { notch, openDay, shoot } from './maquette.ts';
import { MOUSSAKA } from './off.ts';

test.use({ viewport: { width: 390, height: 844 } });

/** Le produit des maquettes, déjà lu, avec la photo de son emballage. */
const scanned = async (db: Db) => {
  const { lastId } = await db.run(
    `INSERT INTO food (source, source_code, name, brand, basis, kcal, protein, carbs, fat, is_dish, image_url, parts_at)
     VALUES ('off', ?, 'Moussaka au bœuf', 'Fleury Michon', 'g', 128, 6.8, 8.1, 7.2, 1,
             'https://images.openfoodfacts.org/images/products/330/274/004/4786/front_fr.1123.200.jpg', '2026-12-20T12:00:00Z')`,
    [MOUSSAKA],
  );
  await db.run("INSERT INTO food_unit (food_id, label, kind, amount, position, origin) VALUES (?, 'part (300 g)', 'autre', 300, 0, 'package')", [lastId]);
};
/** « Hier midi », le bol poulet de la maquette : né d'une photo, il compte pour un seul plat (A10). */
const seenByClaude = async (db: Db) => {
  await db.run("INSERT INTO analysis (entry_id, kind, state) SELECT id, 'photo', 'done' FROM entry WHERE name LIKE 'Bol poulet%'");
};

test('A10 A11 Ajouter : cinq tuiles, hier, quatre listes, et des cartes avec leur image', async ({ page }) => {
  await openDay(page, undefined, { library: true, also: seenByClaude });
  await loadLibrary(page);
  await plus(page).click();
  const sheet = page.getByRole('dialog', { name: 'Ajouter' });
  await expect(sheet.getByRole('listitem').filter({ hasText: 'Bol poulet' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await notch(page, 16);
  await shoot(page, 'Ajouter');
});

test('A18 Ajouter-plat : « moussaka », les recettes d’abord, puis les aliments et les produits', async ({ page }) => {
  await openDay(page, undefined, { library: true, also: scanned });
  await loadLibrary(page);
  await plus(page).click();
  const sheet = page.getByRole('dialog', { name: 'Ajouter' });
  await sheet.getByRole('searchbox').fill('moussaka');
  await expect(sheet.getByRole('heading', { level: 2 })).toHaveText(['Aliment par aliment', 'Aliments et produits']);
  await page.waitForLoadState('networkidle');
  await notch(page, 16);
  await shoot(page, 'Ajouter-plat');
});
