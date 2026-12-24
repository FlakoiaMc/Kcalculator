import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { createEntry } from '../src/db/journal.ts';
import { addPending } from '../src/db/products.ts';
import { openApp } from './app.ts';

/** La file des codes (P8), sur l'accueil. Les règles se prouvent dans Node, src/off/ ; ici, les réveils et l'affichage. */
const CODES = ['3175680011480', '5449000000996'];
const FILES: Record<string, string> = { '3175680011480': 'biscuit', '5449000000996': 'cola' };
const seed = async (db: Db) => {
  for (const code of CODES) await addPending(db, await createEntry(db, { day: '2026-12-24', time: '12:30' }), code);
};

/** Open Food Facts simulé : coupé tant que `on` est faux. */
async function simulate(page: Page, on: boolean) {
  const off = { on, calls: [] as string[] };
  await page.route('https://world.openfoodfacts.org/**', (route) => {
    const code = route.request().url().match(/product\/(\d+)/)![1]!;
    off.calls.push(code);
    if (!off.on) return route.abort();
    const body = readFileSync(`src/off/fixtures/${FILES[code]}.json`, 'utf8');
    return route.fulfill({ body, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } });
  });
  return off;
}

test('P8 au lancement, les lignes en attente se remplissent et une seule annonce le dit', async ({ page }) => {
  const off = await simulate(page, true);
  await openApp(page, { now: '2026-12-24T13:05', seed });
  await expect(page.getByText('2 produits complétés')).toBeVisible();
  await expect(page.getByText('Sésame').first()).toBeVisible();
  await expect(page.getByText('Coca-Cola').first()).toBeVisible();
  expect(off.calls).toEqual(CODES);
});

test('P8 sans réseau rien ne s’affiche en erreur ; au retour, les lignes se remplissent', async ({ page }) => {
  const off = await simulate(page, false);
  await openApp(page, { now: '2026-12-24T13:05', seed });
  await expect(page.getByText(`Produit ${CODES[0]}`).first()).toBeVisible();
  await expect.poll(() => off.calls.length).toBe(1);
  off.on = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText('2 produits complétés')).toBeVisible();
  expect(off.calls).toEqual([CODES[0], ...CODES]);
});
