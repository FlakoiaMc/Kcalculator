import { expect, test, type Page } from '@playwright/test';
import type { FoodInput } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { setWater } from '../src/db/water.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Ce que l'étape 8 ajoute à la lecture d'un jour : les points du bandeau, fibres, sucres et sel, l'eau. */
const TODAY = '2026-12-24';
const now = `${TODAY}T18:40`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const main = (page: Page) => page.getByRole('main');

/** Un plat à 1 kcal le gramme. */
const PLATE: FoodInput = {
  ...{ name: 'Plat témoin', basis: 'g', unit: null, kcal: 100, protein: 5, carbs: 11, fat: 4 },
  ...{ fiber: 1.2, sugars: 4.8, salt: 0.42 },
};
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };

async function eat(db: Db, day: string, food: FoodInput, grams: number, entryId?: number): Promise<number> {
  const id = entryId ?? (await createEntry(db, { day, time: '12:30' }));
  await addFood(db, id, await createFood(db, food), { quantity: grams, unit_label: 'g', unit_amount: 1 });
  return id;
}
const target = (db: Db) => saveTargets(db, { kcal: 2000, protein: 150, carbs: 201, fat: 66 }, '2026-12-01');

test('J24 chaque jour du bandeau porte son point et son mot ; les semaines voisines sont lues d’avance', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      await eat(db, '2026-12-17', PLATE, 2000);
      await eat(db, '2026-12-21', PLATE, 1800);
      await eat(db, '2026-12-22', PLATE, 2300);
      await eat(db, TODAY, PLATE, 900);
    },
  });
  await expect(button(page, 'lundi 21 décembre, dans le budget')).toBeVisible();
  await expect(button(page, 'mardi 22 décembre, au-dessus du budget')).toBeVisible();
  await expect(button(page, 'mercredi 23 décembre, rien noté')).toBeVisible();
  await expect(button(page, 'jeudi 24 décembre, en dessous du budget ou incomplet')).toBeVisible();
  await expect(page.locator('[aria-label="jeudi 17 décembre, dans le budget"]'), 'avant tout balayage').toHaveCount(1);
  await checkScreen(page, 'points-semaine');
});

test('J23 fibres, sucres et sel sous les macros, sur l’accueil et dans l’entrée, avec « au moins »', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      const id = await eat(db, TODAY, PLATE, 1000);
      await eat(db, TODAY, { ...PLATE, ...NOTHING, name: 'Sauce', kcal: 50, sugars: 1, salt: 0 }, 10, id);
    },
  });
  await button(page, 'Page suivante : Fibres, sucres et sel').click();
  const nutrients = page.getByRole('group', { name: 'Fibres, sucres et sel' });
  await expect(nutrients).toContainText(/au moins12\sgFibresviser 30\sg48\sgSucres100\sg au plus4,2\sgSel5\sg au plus/);
  await expect(button(page, 'Page suivante : Sport et eau')).toBeVisible();
  await checkScreen(page, 'points-fibres');
  await button(page, /^Plat témoin, sauce/).click();
  const whole = page.getByRole('group', { name: "Total de l'entrée" });
  for (const text of [/au moins\s*12\sg\s*Fibres/, /48\sg\s*Sucres/, /4,2\sg\s*Sel/]) await expect(whole).toContainText(text);
  await checkScreen(page, 'points-entree');
});

test('S9 l’eau du jour, en litres, se corrige d’un toucher ; elle ne rend pas le jour « noté »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await setWater(db, TODAY, 750)) });
  await expect(main(page).getByText(/^0,75\sl$/)).toBeVisible();
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await expect(button(page, 'jeudi 24 décembre, rien noté')).toBeVisible();
  await checkScreen(page, 'points-eau');
  await button(page, /^Eau, /).click();
  const field = page.getByRole('textbox', { name: 'Eau, en litres' });
  await expect(field).toBeFocused();
  await field.fill('0');
  await expect(field, 'le zéro de « 0,5 » n’emporte pas le champ').toBeVisible();
  await field.fill('1,5');
  await field.blur();
  await expect(main(page).getByText(/^1,5\sl$/)).toBeVisible();
  await button(page, 'mercredi 23 décembre, rien noté').click();
  await expect(button(page, 'Eau, 0 l, modifier')).toBeAttached();
  await button(page, 'jeudi 24 décembre, rien noté').click();
  await button(page, /^Eau, 1,5/).click();
  await field.fill('0');
  await field.blur();
  await expect(button(page, 'Eau, 0 l, modifier')).toBeAttached();
});
