import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';
import { letterAnswer } from './bibliotheque.ts';

/** La bibliothèque sur l'iPhone (R8, D16) : une lettre à la fois, reprise où elle s'est arrêtée, puis sans réseau. */
const tab = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
const status = (page: Page) => page.getByRole('main').getByRole('status');
/** Deux recettes « Protéiné », l'envie de ce jour-là : la première arrive avec la lettre b, la seconde avec la lettre x (letterAnswer). */
const early = (page: Page) => page.getByRole('button', { name: /^Poivrons farcis au quinoa/ });
const late = (page: Page) => page.getByRole('button', { name: /^Saumon au four, fenouil/ });
const API = 'https://www.themealdb.com/api/**';

test('R8 l’onglet la télécharge lettre par lettre ; coupée, elle reprend à la lettre manquante', async ({ page }) => {
  const asked: string[] = [];
  let cut = true;
  let release = () => {};
  await openApp(page, { now: '2026-12-25T12:00' });
  await page.route(API, async (route) => {
    const letter = new URL(route.request().url()).searchParams.get('f')!;
    asked.push(letter);
    if (cut && letter === 'm') {
      await new Promise<void>((resolve) => (release = resolve));
      return route.abort();
    }
    return route.fulfill({ json: letterAnswer(letter), headers: { 'access-control-allow-origin': '*' } });
  });
  await tab(page);
  await expect(status(page)).toHaveText('Les recettes arrivent : 12 lettres sur 26.');
  release();
  await expect(status(page)).toHaveText('Les recettes se chargent une fois, avec du réseau.');
  await expect(early(page), 'ce qui est arrivé sert déjà').toBeVisible();
  await expect(late(page)).toHaveCount(0);
  expect(asked.join('')).toBe('abcdefghijklm');
  cut = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(late(page)).toBeVisible();
  await expect(status(page)).toHaveCount(0);
  expect(asked.join('')).toBe('abcdefghijklmmnopqrstuvwxyz');
});

test('D16 une fois là, elle se relit sans réseau, et ne se redemande pas', async ({ page }) => {
  await openApp(page, { now: '2026-12-25T12:00', library: true });
  await tab(page);
  await expect(late(page)).toBeVisible();
  let asked = 0;
  await page.route(API, (route) => (asked++, route.abort()));
  await page.reload();
  await tab(page);
  await expect(early(page)).toBeVisible();
  await expect(late(page)).toBeVisible();
  await expect(status(page)).toHaveCount(0);
  expect(asked).toBe(0);
});
