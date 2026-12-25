import { expect, test, type Page } from '@playwright/test';
import { addFood, openApp } from './app.ts';
import { month, TODAY } from './decor.ts';
import { saveTargets } from '../src/db/targets.ts';

/** L'accueil au plus près du modèle (doc/plans/visuel.md) : les anneaux, la carte vide, les deux pages, les alignements. */
const now = `${TODAY}T14:10`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const main = (page: Page) => page.getByRole('main');

/** Relève à chaque image la longueur de l'arc des protéines, en centièmes de tour. */
const watch = (page: Page) =>
  page.addInitScript(() => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    const look = () => {
      const arc = document.querySelector('main [class*=gauge] circle[class*=arc]');
      if (arc) seen.push(parseFloat(getComputedStyle(arc).strokeDasharray));
      setTimeout(look, 16);
    };
    look();
  });
const seen = (page: Page) => page.evaluate(() => (window as unknown as { seen: number[] }).seen);
const TARGET = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };

test('J26 visuel.md « Mouvement » : l’anneau se remplit à l’ouverture, et au premier repas du jour', async ({ page }) => {
  await watch(page);
  await openApp(page, { now, seed: async (db) => void (await saveTargets(db, TARGET, '2026-12-01')) });
  await expect(button(page, /^1.961 kcal restantes$/)).toBeVisible();
  expect(await seen(page)).toEqual([]);
  await addFood(page, 'riz blanc cuit', 'Riz blanc, cuit, sans sel ajouté');
  await expect.poll(async () => new Set(await seen(page)).size).toBeGreaterThan(5);
  await page.waitForTimeout(1200);
  await page.reload();
  await expect.poll(async () => new Set(await seen(page)).size).toBeGreaterThan(5);
  await page.waitForTimeout(1200);
  const all = await seen(page);
  expect(all[0]).toBeLessThan(all.at(-1)! / 2);
  expect(all).toEqual([...all].sort((a, b) => a - b));
});

test('J26 visuel.md « Mouvement » : rien ne bouge si le mouvement est réduit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watch(page);
  await openApp(page, { now, seed: month });
  await expect(button(page, 'Page suivante : Fibres, sucres et sel')).toBeVisible();
  await page.waitForTimeout(500);
  expect(new Set(await seen(page)).size).toBe(1);
});

test('J34 un jour vide invite à noter, dans la section du moment ; J32 sans cible, la jauge est vide', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
  await expect(main(page).locator('[data-blocks]').first()).toHaveAttribute('data-blocks', /^(empty ?){20}$/);
  await main(page).locator('section').nth(1).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByRole('searchbox', { name: 'Chercher un aliment' })).toBeVisible();
});

test('J25 deux pages, et plus rien du sport, de l’eau, de la série ni des jalons, même avec les données d’avant', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await month(db);
      await db.run("UPDATE target_period SET sport_mode = 'daily'");
      await db.run("INSERT INTO workout (day, time, name, minutes, net_kcal) VALUES (?, '07:15', 'Padel', 60, 638)", [TODAY]);
      await db.run('INSERT INTO water (day, ml) VALUES (?, 750)', [TODAY]);
    },
  });
  await expect(button(page, /^1.961 − [\d\s]+$/)).toBeVisible();
  await button(page, 'Page suivante : Fibres, sucres et sel').click();
  await expect(button(page, 'Page suivante : Calories et macros')).toBeVisible();
  await expect(main(page)).not.toContainText(/sport|padel|séance|\beau\b|litre|affilée|jalon/i);
  await expect(main(page).getByRole('button', { name: /sport|séance|\beau\b|affilée|jalon/i })).toHaveCount(0);
});

test('J23, J19 les trois anneaux restent en ligne quand une carte dit « au moins »', async ({ page }) => {
  await openApp(page, { now, seed: month });
  const page2 = main(page).getByRole('group', { name: 'Fibres, sucres et sel' });
  await expect(page2.getByText('au moins')).toHaveCount(1);
  const tops = await page2.locator('[class*=gauge]').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(tops).toHaveLength(3);
  expect(new Set(tops).size).toBe(1);
});

test('visuel.md l’icône d’une rangée reste ronde, dans tous les réglages', async ({ page }) => {
  await openApp(page, { now, seed: month });
  await button(page, 'Réglages').click();
  await expect(page.getByRole('switch', { name: /^Report/ })).toBeVisible();
  const sizes = await main(page).locator('[class*=medallion]').evaluateAll((all) => all.map((el) => [el.clientWidth, el.clientHeight].join('×')));
  expect(sizes.length).toBeGreaterThan(3);
  expect(new Set(sizes)).toEqual(new Set(['38×38']));
});
