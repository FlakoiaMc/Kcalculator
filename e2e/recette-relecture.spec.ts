import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import { BODY_PHOTOS } from '../src/db/analysis.ts';
import { weigh } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets } from '../src/db/targets.ts';
import { databaseFile, openApp } from './app.ts';

/** Relecture de l'étape 9 : ce que le code promet et que l'écran ne tient pas. */
const TODAY = '2026-12-24';
const now = `${TODAY}T13:05`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

/** Il y a deux jours : un repas en attente, seul. Hier : le même, à côté d'un plat connu. */
async function waiting(db: Db) {
  await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, addDays(TODAY, -5));
  const none = { fiber: null, sugars: null, salt: null, unit: null } as const;
  const food = await createFood(db, { ...none, name: 'Plat témoin', basis: 'g', kcal: 100, protein: 5, carbs: 11, fat: 4 });
  const mystery = await createFood(db, { ...none, name: 'Sauce mystère', basis: 'g', kcal: null, protein: null, carbs: null, fat: null });
  const pend = async (day: string) => {
    const id = await createEntry(db, { day, time: '20:00', name: 'couscous' });
    await db.run("INSERT INTO analysis (entry_id, kind, input_text, state, error) VALUES (?, 'text', 'couscous', 'failed', 'non')", [id]);
  };
  await pend(addDays(TODAY, -2));
  await pend(addDays(TODAY, -1));
  const known = await createEntry(db, { day: addDays(TODAY, -1), time: '12:30' });
  await addFood(db, known, food, { quantity: 1000, unit_label: 'g', unit_amount: 1 });
  const lost = await createEntry(db, { day: addDays(TODAY, -3), time: '12:30' });
  await addFood(db, lost, mystery, { quantity: 10, unit_label: 'g', unit_amount: 1 });
}
const cells = async (page: Page, day: RegExp) =>
  (await page.getByRole('table', { name: /^Mangé et budget/ }).getByRole('row', { name: day }).getByRole('cell').allInnerTexts()).map((x) => x.replace(/\s/g, ' '));
async function progress(page: Page) {
  await openApp(page, { now, seed: waiting });
  await page.getByRole('navigation').getByRole('button', { name: 'Progrès' }).click();
  await expect(page.getByRole('table', { name: /^Mangé et budget/ })).toBeAttached();
}

test('règle 3 S4 un jour dont le seul repas attend son analyse : ses macros disent « ? », pas « 0 g »', async ({ page }) => {
  await progress(page);
  const row = await cells(page, /^mardi 22/);
  console.log('ATTENTE SEULE', row);
  expect(row.slice(-3)).toEqual(['?', '?', '?']);
});

test('J19 S4 un repas en attente à côté d’un plat connu : les macros disent « au moins », comme les calories', async ({ page }) => {
  await progress(page);
  const row = await cells(page, /^(hier|mercredi 23)/i);
  console.log('ATTENTE ET PLAT', row);
  expect(row[0]).toContain('au moins');
  expect(row.slice(-3).every((text) => text.startsWith('au moins'))).toBe(true);
});

test('J19 S4 un jour dont rien n’est connu : ses macros disent « ? », pas « au moins 0 g »', async ({ page }) => {
  await progress(page);
  const row = await cells(page, /^lundi 21/);
  console.log('INCONNU', row);
  expect(row.slice(-3)).toEqual(['?', '?', '?']);
});

test('C10 parcours passé après la taille et le poids : le poids donné n’est pas perdu', async ({ page }) => {
  await openApp(page, { now, welcome: true, storage: 'indexeddb' });
  const next = () => button(page, 'Continuer').click();
  await next();
  await page.getByRole('radio', { name: 'Homme' }).check();
  await next();
  await page.getByLabel('Date de naissance').fill('1996-01-01');
  await next();
  await page.getByRole('textbox', { name: 'Taille' }).fill('180');
  await page.getByRole('textbox', { name: 'Poids' }).fill('80');
  await next();
  await button(page, 'Passer').click();
  await page.getByRole('navigation').getByRole('button', { name: 'Réglages' }).click();
  const body = button(page, /^Mon corps/);
  await expect(body).toContainText('180');
  console.log('CORPS', (await body.innerText()).replace(/\s+/g, ' '));
  await expect(body).toContainText('80');
  await expect(body).toContainText(/80\skg/);
});

/** Un réseau présent mais mort : chaque appel échoue au bout de 2,5 s. */
async function deadNetwork(page: Page) {
  let calls = 0;
  await page.addInitScript(() => localStorage.setItem('kcal.key', 'sk-ant-essai'));
  await page.route('https://api.anthropic.com/v1/messages', async (route) => {
    calls++;
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await route.abort();
  });
  const seed = async (db: Db) => {
    for (const name of ['couscous', 'tajine']) {
      const id = await createEntry(db, { day: TODAY, time: '12:30', name });
      await db.run("INSERT INTO analysis (entry_id, kind, input_text) VALUES (?, 'text', ?)", [id, name]);
    }
  };
  await openApp(page, { now, seed });
  await expect.poll(() => calls).toBe(1);
  return () => calls;
}

test('I12 réseau mort, témoin : un appel, puis 30 s d’attente', async ({ page }) => {
  const calls = await deadNetwork(page);
  await page.waitForTimeout(10_000);
  expect(calls()).toBeLessThanOrEqual(2);
});

test('I12 J15 réseau mort, « Annuler » une suppression : la file ne rappelle pas sans arrêt', async ({ page }) => {
  const calls = await deadNetwork(page);
  await button(page, 'Plus : tajine').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await button(page, 'Annuler').click();
  const before = calls();
  await page.waitForTimeout(20_000);
  console.log('APPELS EN 20 S', calls() - before);
  expect(calls() - before).toBeLessThanOrEqual(3);
});

for (const [cap, kcal, name] of [[200, 90, 'report allumé, sous le budget'], [0, 90, 'report éteint, sous le budget'], [200, 160, 'report allumé, dans le budget']] as const)
  test(`partie 16 deux ans de journal, ${name} : l’accueil et Progrès répondent, jalons compris`, async ({ page }) => {
    test.setTimeout(180_000);
    const seed = async (db: Db) => {
      await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, '2024-12-20');
      await db.run('UPDATE target_period SET rollover_cap = ?', [cap]);
      await db.tx(async (tx) => {
        const entries: (string | number)[][] = [], lines: (string | number)[][] = [];
        for (let e = 0; e < 2190; e++) {
          entries.push([e + 1, addDays(TODAY, -Math.floor(e / 3)), `12:0${e % 3}`, 'lunch']);
          for (let l = 0; l < 4; l++) lines.push([e + 1, l, kcal]);
        }
        await tx.batch('INSERT INTO entry (id, day, time, meal) VALUES (?,?,?,?)', entries);
        await tx.batch("INSERT INTO entry_line (entry_id, position, name, quantity, kcal, protein, carbs, fat) VALUES (?, ?, 'Riz', 100, ?, 5, 10, 3)", lines);
      });
      for (let i = 0; i < 700; i++) await weigh(db, addDays(TODAY, -i), 80 + (i % 30) / 10);
    };
    await openApp(page, { now, seed });
    await expect(button(page, 'Ajouter')).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    // Quatre fois moins vite, comme les mesures de l'étape 1a. Le worker de SQLite, lui, n'est pas ralenti.
    await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let t = Date.now();
    await page.getByRole('button', { name: /^hier|^mercredi 23/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Hier' }).or(page.getByRole('button', { name: /^Hier/ })).first()).toBeVisible({ timeout: 60_000 });
    const day = Date.now() - t;
    t = Date.now();
    await page.getByRole('navigation').getByRole('button', { name: 'Progrès' }).click();
    await expect(page.getByRole('heading', { name: 'Série' })).toBeVisible({ timeout: 60_000 });
    const first = Date.now() - t;
    await expect(button(page, /^Jalons/)).toBeVisible({ timeout: 90_000 });
    const all = Date.now() - t;
    console.log(`MESURE ${name} : changer de jour ${day} ms, Progrès ${first} ms, jalons ${all} ms`);
    expect(first).toBeLessThan(2000);
  });

/** Les noms des images rangées sur l'iPhone. */
const images = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const opening = indexedDB.open('kcalculator-photos', 1);
        opening.onsuccess = () => {
          const asking = opening.result.transaction('photos').objectStore('photos').getAllKeys();
          asking.onsuccess = () => (opening.result.close(), done(asking.result as string[]));
        };
      }),
  );

test('D7 D9 D12 base disparue, sauvegarde importée : les photos de progression encore sur l’iPhone ne sont pas effacées', async ({ page }) => {
  const list = ['2026-10-01', '2026-12-03'].map((day) => ({ day, file: `${day}.jpg` }));
  await page.addInitScript(() => localStorage.setItem('kcal.base', '1'));
  await openApp(page, { now, storage: 'indexeddb' });
  await expect(page.getByRole('heading', { name: 'Tes repas ne sont plus sur cet iPhone.' })).toBeVisible();
  await page.evaluate(async (names) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 300, height: 400 });
    canvas.getContext('2d')!.fillRect(0, 0, 300, 400);
    const bytes = await (await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), 'image/jpeg'))).arrayBuffer();
    await new Promise<void>((done) => {
      const opening = indexedDB.open('kcalculator-photos', 1);
      opening.onupgradeneeded = () => opening.result.createObjectStore('photos');
      opening.onsuccess = () => {
        const writing = opening.result.transaction('photos', 'readwrite');
        for (const name of names) writing.objectStore('photos').put(bytes, name);
        writing.oncomplete = () => (opening.result.close(), done());
      };
    });
  }, list.map(({ file }) => file));
  expect(await images(page)).toHaveLength(2);
  const buffer = await databaseFile(async (db) => {
    const id = await createEntry(db, { day: TODAY, time: '12:30', name: 'Soupe de courge' });
    await db.run("INSERT INTO entry_line (entry_id, position, name, quantity, kcal) VALUES (?, 0, 'Soupe', 100, 40)", [id]);
    await writeState(db, BODY_PHOTOS, list);
  });
  const picking = page.waitForEvent('filechooser');
  await button(page, 'Importer une sauvegarde').click();
  await (await picking).setFiles({ name: 'a.db', mimeType: 'application/octet-stream', buffer });
  await expect(page.getByRole('listitem').filter({ hasText: 'Soupe de courge' })).toBeVisible();
  await page.waitForTimeout(1500);
  const left = await images(page);
  console.log('IMAGES RESTANTES', left);
  expect(left).toHaveLength(2);
});
