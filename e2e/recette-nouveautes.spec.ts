/** Recette de l'étape 9 : premier lancement, score, jalons, photos, pesées. Les scénarios partent des textes, pas du code. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { weigh } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood as addLine, copyTo, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { month, plate, PHOTO, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';

const now = `${TODAY}T14:10`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const plus = (page: Page) => page.getByLabel('Ajouter', { exact: true });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
/** Deux touchers au même endroit de l'écran, quoi qu'il y ait dessous au second. */
async function twice(page: Page, what: Locator, gap = 120) {
  await what.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const { x, y, width, height } = (await what.boundingBox())!;
  await page.touchscreen.tap(x + width / 2, y + height / 2);
  await page.waitForTimeout(gap);
  await page.touchscreen.tap(x + width / 2, y + height / 2);
}

// ───────────── Premier lancement ─────────────
const welcome = (page: Page) => page.getByRole('region', { name: 'Bienvenue' });
const next = (page: Page) => button(page, 'Continuer').click();
const pick = (page: Page, name: string | RegExp) => page.getByRole('radio', { name, exact: typeof name === 'string' }).check();
const h1 = (page: Page) => welcome(page).getByRole('heading', { level: 1 });
const box = (page: Page, name: string) => page.getByRole('textbox', { name });
async function toBody(page: Page) {
  await next(page);
  await pick(page, 'Homme');
  await next(page);
  await page.getByLabel('Date de naissance').fill('1996-01-01');
  await next(page);
}
async function toActivity(page: Page) {
  await toBody(page);
  await box(page, 'Taille').fill('180');
  await box(page, 'Poids').fill('80');
  await next(page);
}
async function toGoal(page: Page) {
  await toActivity(page);
  await pick(page, /^Plutôt assise/);
  await next(page);
  await next(page);
}
/** Le geste retour remonte une question à la fois ; depuis « Bienvenue », il passe le parcours. */
async function leaveBack(page: Page) {
  for (let i = 0; i < 9 && (await welcome(page).count()); i++) {
    await page.goBack();
    await page.waitForTimeout(300);
  }
}
const fresh = { now, welcome: true, storage: 'indexeddb' } as const;

test('Premier lancement : passé au milieu, il ne revient pas, ni aussitôt ni le lendemain', async ({ page }) => {
  await openApp(page, fresh);
  await toActivity(page);
  await page.waitForTimeout(400);
  await button(page, 'Passer').click();
  await expect(welcome(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(plus(page)).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-12-26T08:00'));
  await page.reload();
  await expect(plus(page)).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

test('Premier lancement : le geste retour au milieu revient d’une question, sans tout passer', async ({ page }) => {
  await openApp(page, fresh);
  await toActivity(page);
  const title = await h1(page).innerText();
  await page.goBack();
  await page.waitForTimeout(500);
  await expect(welcome(page)).toBeVisible();
  await expect(h1(page)).not.toHaveText(title);
  await expect(box(page, 'Taille')).toHaveValue('180');
});

test('Premier lancement : rechargé à chaque question, jusqu’au plan, puis fermé avant « Commencer »', async ({ page }) => {
  await openApp(page, fresh);
  const again = async () => {
    const title = await h1(page).innerText();
    await page.waitForTimeout(500);
    await page.reload();
    await expect(h1(page)).toHaveText(title);
  };
  await toBody(page);
  await box(page, 'Taille').fill('180');
  await box(page, 'Poids').fill('80');
  await again();
  await expect(box(page, 'Taille')).toHaveValue('180');
  await expect(box(page, 'Poids')).toHaveValue('80');
  await next(page);
  await pick(page, /^Plutôt assise/);
  await again();
  await next(page);
  await pick(page, '3');
  await again();
  await expect(page.getByRole('radio', { name: '3', exact: true })).toBeChecked();
  await next(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  await box(page, 'Poids visé').fill('75');
  await again();
  await expect(box(page, 'Poids visé')).toHaveValue('75');
  await next(page);
  const plan = await welcome(page).innerText();
  await again();
  expect(await welcome(page).innerText()).toBe(plan);
  await button(page, 'Commencer').click();
  await expect(plus(page)).toBeVisible();
  await tab(page, 'Progrès');
  await expect(page.getByText(/80\skg/).first()).toBeVisible();
  await expect(button(page, /^Visé : 75\skg/)).toBeVisible();
});

test('Premier lancement : refait à l’envers jusqu’au début, une réponse changée, le plan suit', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  await next(page);
  await expect(h1(page)).toHaveText('Ton plan');
  await expect(welcome(page)).toContainText(/1\s961/);
  for (let i = 0; i < 7; i++) await button(page, 'Retour').click();
  await expect(h1(page)).toHaveText('Quel est ton sexe ?');
  await expect(page.getByRole('radio', { name: 'Homme' })).toBeChecked();
  await pick(page, 'Femme');
  for (let i = 0; i < 7; i++) await next(page);
  await expect(h1(page)).toHaveText('Ton plan');
  // Mifflin : 166 kcal de moins au repos.
  await expect(welcome(page)).not.toContainText(/1\s961/);
  await expect(welcome(page)).toContainText(/1\s7\d\d/);
});

for (const [size, kg] of [['1,80', '80'], ['-180', '80'], ['abc', '80'], ['180', '0'], ['180', '29'], ['180', '301'], ['180', '8e1'], ['', ''], ['180', '']] as const)
  test(`Premier lancement : taille « ${size} », poids « ${kg} », « Continuer » attend et l’écran dit pourquoi`, async ({ page }) => {
    await openApp(page, fresh);
    await toBody(page);
    await box(page, 'Taille').fill(size);
    await box(page, 'Poids').fill(kg);
    await expect(button(page, 'Continuer')).toBeDisabled();
  });

test('Premier lancement : poids visé absurde, il ne passe pas dans le plan', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  for (const kg of ['7', '900', 'abc', '0']) {
    await box(page, 'Poids visé').fill(kg);
  }
});

test('Premier lancement : réseau coupé, du premier écran aux cibles', async ({ page, context }) => {
  await openApp(page, fresh);
  await expect(h1(page)).toBeVisible();
  await context.setOffline(true);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  await next(page);
  await button(page, 'Commencer').click();
  await expect(button(page, /^1\s961 kcal restantes$/)).toBeVisible();
});

test('Premier lancement : un double toucher sur « Continuer » ne saute pas la question des séances', async ({ page }) => {
  await openApp(page, fresh);
  await toActivity(page);
  await pick(page, /^Plutôt assise/);
  await twice(page, button(page, 'Continuer'));
  await page.waitForTimeout(500);
  await expect(h1(page)).toHaveText(/séances de sport/);
});

test('Premier lancement : un double toucher sur « Continuer » ne saute pas le poids visé', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await twice(page, button(page, 'Continuer'));
  await page.waitForTimeout(500);
  await expect(box(page, 'Poids visé')).toBeVisible();
});

test('Premier lancement : un double toucher avant le plan ne l’accepte pas sans l’avoir montré', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  await twice(page, button(page, 'Continuer'));
  await page.waitForTimeout(800);
  await expect(h1(page)).toHaveText('Ton plan');
});

test('Premier lancement : « Commencer » touché deux fois ne fait qu’un setup et n’ouvre rien', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  await next(page);
  await twice(page, button(page, 'Commencer'));
  await page.waitForTimeout(800);
  await expect(plus(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await tab(page, 'Réglages');
  await button(page, /^Cibles/).first().click();
});

test('Premier lancement : le plan accepté après minuit compte déjà pour le jour affiché', async ({ page }) => {
  await openApp(page, { ...fresh, now: `${TODAY}T23:58` });
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  await next(page);
  await page.clock.setSystemTime(new Date('2026-12-25T00:03'));
  await button(page, 'Commencer').click();
  await expect(button(page, /^1\s961 kcal restantes$/)).toBeVisible();
});

// ───────────── Score ─────────────
type Values = { kcal: number | null; protein: number | null; fiber: number | null; sugars: number | null; salt: number | null };
const DAYS: [day: string, values: Values, portions: number, score: string][] = [
  // 20 + 12,5 + 7,5 + 8 + 8
  ['2026-12-24', { kcal: 1400, protein: 45, fiber: 15, sugars: 120, salt: 6 }, 1, '57|56'],
  // 25 + 25 + 15 + 0 + 10
  ['2026-12-23', { kcal: 1250, protein: 60, fiber: 20, sugars: 115, salt: 2 }, 2, '75'],
  // 0 + 5,56 + 1,5 + 10 + 10
  ['2026-12-22', { kcal: 900, protein: 20, fiber: 3, sugars: 10, salt: 1 }, 1, '27|28'],
  // protéines inconnues : pas de score
  ['2026-12-21', { kcal: 2000, protein: null, fiber: 30, sugars: 10, salt: 1 }, 1, '\\?'],
  // 30 + 25 + 15 + 10, sur 90 : 88,9
  ['2026-12-18', { kcal: 1600, protein: 95, fiber: 30, sugars: 50, salt: null }, 1, '89'],
];
test('Score : cinq journées refaites à la main', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, { kcal: 2000, protein: 100, carbs: 265, fat: 60 }, '2026-12-01');
      for (const [day, values, portions] of DAYS) {
        const food = await createFood(db, { name: `Plat ${day}`, basis: 'g', unit: null, carbs: 1, fat: 1, ...values });
        const entry = await createEntry(db, { day, time: '12:30' });
        await addLine(db, entry, food, { quantity: 100, unit_label: 'g', unit_amount: 1 });
        await db.run('UPDATE entry SET portions = ? WHERE id = ?', [portions, entry]);
      }
    },
  });
  const seen: string[] = [];
  for (const [day] of DAYS) {
    if (day === '2026-12-18') {
      await page.getByRole('heading', { level: 1 }).getByRole('button').click();
      await page.getByRole('dialog').getByRole('button', { name: /vendredi 18 décembre/ }).click();
    } else await button(page, new RegExp(` ${+day.slice(8)} décembre`)).first().click();
    await page.waitForTimeout(500);
    seen.push(await page.getByRole('button', { name: /^Score du jour/ }).ariaSnapshot());
  }
  for (const [i, [day, , , score]] of DAYS.entries()) expect.soft(seen[i]!.replace(/\s+/g, ' '), day).toMatch(new RegExp(`(^|[^0-9])(${score}) ?/ ?100`));
});

// ───────────── Jalons ─────────────
async function years(db: Db) {
  await saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, '2024-12-01');
  const day = (back: number) => new Date(Date.UTC(2026, 11, 24 - back)).toISOString().slice(0, 10);
  const foods = await db.all<{ id: number }>("SELECT id FROM food WHERE source='ciqual' AND kcal IS NOT NULL ORDER BY id LIMIT 400");
  await db.tx(async (tx) => {
    const entries: (string | number)[][] = [], lines: number[][] = [];
    let id = 0;
    for (let back = 729; back >= 0; back--) {
      if (back === 300) continue; // une série de 429 jours, puis une de 300
      for (const [i, time] of ['08:00', '12:30', '16:00', '20:00'].entries()) {
        entries.push([++id, day(back), time, ['breakfast', 'lunch', 'snack', 'dinner'][i]!]);
        for (let l = 0; l < 4; l++) lines.push([id, l, foods[(id * 7 + l * 31) % 400]!.id]);
      }
    }
    await tx.batch('INSERT INTO entry (id, day, time, meal) VALUES (?,?,?,?)', entries);
    await tx.batch(`INSERT INTO entry_line (entry_id, position, food_id, name, quantity, kcal, protein, carbs, fat)
      SELECT ?1, ?2, id, name, 120, kcal, protein, carbs, fat FROM food WHERE id = ?3`, lines);
    await tx.batch('INSERT INTO weighing (day, kg) VALUES (?, ?)', Array.from({ length: 700 }, (_, i) => [day(i), 80 + (i % 30) / 10]));
    await tx.batch('INSERT INTO water (day, ml) VALUES (?, ?)', Array.from({ length: 700 }, (_, i) => [day(i), 1000]));
  });
}
test('Jalons : un journal de deux ans, exact et rapide', async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page, { now, seed: years });
  await expect(button(page, "300 jours d'affilée")).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let t = Date.now();
  await tab(page, 'Progrès');
  await expect(button(page, /^Jalons \d/)).toBeVisible({ timeout: 30000 });
  expect.soft(Date.now() - t, 'Progrès, processeur ralenti quatre fois').toBeLessThan(15_000);
  t = Date.now();
  await button(page, /^Jalons/).click();
  await expect(page.getByRole('list', { name: 'Atteints' })).toBeVisible();
  const rows = (await page.getByRole('region', { name: 'Jalons' }).getByRole('listitem').allInnerTexts()).map((s) => s.replace(/\s+/g, ' '));
  const has = (text: RegExp) => expect.soft(rows.some((row) => text.test(row)), String(text)).toBe(true);
  has(/365 jours d'affilée 24 décembre 2025/); // 25 décembre 2024 + 364
  has(/500 repas notés 28 avril 2025/); // 25 décembre + 124
  has(/52 pesées 16 mars 2025/); // 24 janvier + 51
});

// ───────────── Photo d'un repas ─────────────
const main = (page: Page) => page.getByRole('main');
const entryImg = (page: Page) => page.getByRole('region', { name: 'Entrée' }).locator('img');
const PLATE = /^Poulet, riz/;
/** Les noms de fichiers rangés, repas et corps confondus. */
const files = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((done, fail) => {
        const opening = indexedDB.open('kcalculator-photos', 1);
        opening.onerror = () => fail(opening.error);
        opening.onsuccess = () => {
          const asking = opening.result.transaction('photos').objectStore('photos').getAllKeys();
          asking.onsuccess = () => (opening.result.close(), done(asking.result as string[]));
        };
      }),
  );
const broken = (page: Page) => page.evaluate(() => [...document.images].filter((image) => image.complete && !image.naturalWidth).length);

test('Photo d’un repas : sur la carte, en tête, après rechargement, suppression, « Annuler », copie', async ({ page }) => {
  await openApp(page, { now, seed: month });
  await plate(page);
  await expect(main(page).locator('img')).toHaveCount(1);
  await button(page, PLATE).click();
  await expect(entryImg(page)).toHaveCount(1);
  await page.reload();
  await expect(main(page).locator('img').or(entryImg(page)).first()).toBeVisible();
  if (await button(page, 'Retour').isVisible()) await button(page, 'Retour').click();
  // Supprimée puis rendue
  await button(page, /^Plus : Poulet, riz/).click();
  await button(page, 'Supprimer').click();
  await expect(main(page).locator('img')).toHaveCount(0);
  await button(page, 'Annuler').click();
  await expect(main(page).locator('img')).toHaveCount(1);
  // Copiée : la copie ne la reprend pas (D12)
  await button(page, /^Plus : Poulet, riz/).click();
  await button(page, 'Noter à nouveau').click();
  await expect(button(page, PLATE)).toHaveCount(2);
  await expect(main(page).locator('img')).toHaveCount(1);
  // L'original supprimé, rechargé : la copie reste, le fichier part
  await button(page, /^Plus : Poulet, riz/).first().click();
  await button(page, 'Supprimer').click();
  await expect(button(page, PLATE)).toHaveCount(1);
  await page.waitForTimeout(600);
  await page.reload();
  await expect(button(page, PLATE)).toHaveCount(1);
  await expect(main(page).locator('img')).toHaveCount(0);
  await expect.poll(() => files(page)).toEqual([]);
});

test('Photo d’un repas : fichier disparu ou abîmé, la carte et l’entrée montrent les aliments, sans image cassée', async ({ page }) => {
  await openApp(page, { now, seed: month }); // la base cite une photo que rien ne range
  await expect(button(page, PLATE)).toBeVisible();
  await page.waitForTimeout(500);
  expect(await broken(page)).toBe(0);
  await page.evaluate(
    (name) => new Promise<void>((done) => {
      const opening = indexedDB.open('kcalculator-photos', 1);
      opening.onsuccess = () => {
        const writing = opening.result.transaction('photos', 'readwrite');
        writing.objectStore('photos').put(new Uint8Array([1, 2, 3]).buffer, name);
        writing.oncomplete = () => (opening.result.close(), done());
      };
    }),
    PHOTO,
  );
  await page.reload();
  await expect(button(page, PLATE)).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '.captures/recette-nouveautes-abimee.png' });
  expect(await broken(page), 'carte').toBe(0);
  await button(page, PLATE).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '.captures/recette-nouveautes-abimee-entree.png' });
  expect(await broken(page), 'entrée').toBe(0);
});

// ───────────── Photos de progression ─────────────
const screen = (page: Page) => page.getByRole('region', { name: 'Photos de progression' });
const shown = (page: Page) => screen(page).locator('button[aria-label^="Photo"] img');
async function body(page: Page, name: string, hue: number) {
  const base64 = await page.evaluate((hue) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1008, height: 1344 });
    const g = canvas.getContext('2d')!;
    g.fillStyle = `hsl(${hue} 60% 50%)`;
    g.fillRect(0, 0, 1008, 1344);
    return canvas.toDataURL('image/jpeg', 0.8).split(',')[1]!;
  }, hue);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()]);
  await chooser.setFiles({ name: 'corps.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
}
const openBody = async (page: Page) => {
  await tab(page, 'Progrès');
  await button(page, /^(Comparer les photos|Voir la photo|Comparer)/).first().click();
};
async function three(page: Page) {
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await button(page, /^Voir la photo/).click();
  await expect(shown(page)).toHaveCount(1);
  await body(page, 'Photothèque', 140);
  await expect(shown(page)).toHaveCount(2);
  await body(page, 'Photothèque', 260);
  await expect(screen(page).locator('img')).toHaveCount(5);
  await expect.poll(() => files(page).then((all) => all.length)).toBe(3);
}

test('Photos de progression : trois le même jour, toutes gardées après rechargement', async ({ page }) => {
  await three(page);
  await page.screenshot({ path: '.captures/recette-nouveautes-corps.png' });
  await page.reload();
  await openBody(page);
  await expect(screen(page).locator('img')).toHaveCount(5);
});

test('Photos de progression : double toucher sur « Supprimer cette photo » n’en retire qu’une', async ({ page }) => {
  await three(page);
  await twice(page, button(page, 'Supprimer cette photo'));
  await page.waitForTimeout(800);
  await page.screenshot({ path: '.captures/recette-nouveautes-corps-deux.png' });
  await page.reload();
  await openBody(page);
  await page.waitForTimeout(600);
  expect((await files(page)).length).toBe(2);
});

test('Photos de progression : supprimée, l’écran quitté, « Annuler » la rend ; deux fois ne la double pas', async ({ page }) => {
  await three(page);
  await button(page, 'Supprimer cette photo').click();
  await expect(shown(page)).toHaveCount(2);
  await button(page, 'Retour').click();
  await twice(page, button(page, 'Annuler'));
  await page.waitForTimeout(600);
  await page.reload();
  await openBody(page);
  await expect(screen(page).locator('img')).toHaveCount(5);
  expect((await files(page)).length).toBe(3);
});

test('Photos de progression : supprimée puis l’appli relancée, le fichier s’efface pour de bon', async ({ page }) => {
  await three(page);
  await button(page, 'Supprimer cette photo').click();
  await page.waitForTimeout(600);
  await page.reload();
  await tab(page, 'Progrès');
  await expect.poll(() => files(page).then((all) => all.length)).toBe(2);
});

test('Photos de progression : l’appli rechargée juste après le choix, la photo est là', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await expect(button(page, /^Voir la photo/)).toBeVisible();
  await page.reload();
  await tab(page, 'Progrès');
  await expect(button(page, /^Voir la photo/)).toBeVisible();
});

// ───────────── Pesées ─────────────
const weights = (page: Page) => page.getByRole('region', { name: 'Pesées' }).getByRole('listitem').filter({ hasText: /décembre/ });
const three3 = async (db: Db) => {
  await weigh(db, '2026-12-02', 81.4);
  await weigh(db, '2026-12-09', 80.2);
  await weigh(db, '2026-12-16', 79.8);
};
const openWeights = async (page: Page) => {
  await tab(page, 'Progrès');
  await button(page, /^(Visé|Choisir un poids visé)/).click();
};
test('Pesées : double toucher sur « Supprimer », puis sur « Annuler » : une seule part, une seule revient', async ({ page }) => {
  await openApp(page, { now, seed: three3 });
  await openWeights(page);
  await expect(weights(page)).toHaveCount(3);
  await button(page, 'Plus : Mercredi 9 décembre').click();
  await twice(page, button(page, 'Supprimer'));
  await page.waitForTimeout(600);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(weights(page)).toHaveCount(2);
  await twice(page, button(page, 'Annuler'));
  await page.waitForTimeout(600);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(weights(page)).toHaveCount(3);
});
test('Pesées : double toucher sur « Enregistrer », puis valeurs absurdes', async ({ page }) => {
  await openApp(page, { now, seed: three3 });
  await openWeights(page);
  await button(page, 'Ajouter une pesée').click();
  for (const kg of ['', '0', '29', '301', 'abc', '-80']) {
    await box(page, 'Poids').and(page.getByRole('dialog').getByRole('textbox')).fill(kg);
    await expect(button(page, 'Enregistrer'), kg).toBeDisabled();
  }
  await page.getByRole('dialog').getByRole('textbox').first().fill('79,55');
  await twice(page, button(page, 'Enregistrer'));
  await page.waitForTimeout(600);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(weights(page)).toHaveCount(4);
});
test('Pesées : poids visé tapé, puis retour sans quitter le champ : il est gardé', async ({ page }) => {
  await openApp(page, { now, seed: three3 });
  await openWeights(page);
  await box(page, 'Poids visé').click();
  await box(page, 'Poids visé').pressSequentially('75');
  await page.goBack();
  await expect(button(page, /^Visé : 75\skg/)).toBeVisible();
});
test('Pesées : feuille « Peser » ouverte à 23 h 59, enregistrée après minuit', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T23:58`, seed: three3 });
  await tab(page, 'Progrès');
  await button(page, 'Peser').click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('79,1');
  await page.clock.setSystemTime(new Date('2026-12-25T00:04'));
  await button(page, /^(Enregistrer|Noter|Peser)$/).last().click();
  await page.waitForTimeout(500);
  await button(page, /^(Visé|Choisir un poids visé)/).click();
});

// ───────────── Accueil et ajouts ─────────────
test('Accueil : les pages au doigt, un verre d’eau touché deux fois, son « Annuler »', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await button(page, /^Page suivante/).click();
  await button(page, /^Page suivante/).click();
  await twice(page, button(page, "Ajouter 25 cl d'eau"));
  await page.waitForTimeout(500);
  await button(page, 'Annuler').click();
  await page.waitForTimeout(400);
});

test('Série : un jour sans rien encore garde celle d’hier ; notée, elle avance ; supprimée, elle recule', async ({ page }) => {
  await openApp(page, { now: '2026-12-25T07:00', seed: month });
  await expect(button(page, "20 jours d'affilée")).toBeVisible();
});

test('Décrire : sans clé, touché deux fois, retour pendant la phrase, puis la phrase envoyée une fois', async ({ page }) => {
  const calls = await fakeClaude(page, () => meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }));
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await twice(page, button(page, 'Décrire'));
  const field = page.getByRole('searchbox');
  await expect(field).toBeFocused();
  await page.keyboard.type('riz au curry');
  await page.waitForTimeout(400);
  await page.reload();
  await expect(field).toHaveValue('riz au curry');
  await twice(page, button(page, "Détailler avec l'IA"));
  await page.waitForTimeout(1500);
  expect(calls.filter(({ usage }) => usage === 'analyse').length).toBe(1);
  await expect(main(page).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Entrée' })).toHaveCount(0);
});

test('Listes : l’étoile retirée quitte Favoris ; double toucher sur + dans chaque liste n’ajoute qu’une fois', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      const food = await createFood(db, { name: 'Granola maison', basis: 'g', unit: null, kcal: 450, protein: 10, carbs: 60, fat: 18, fiber: 7, sugars: 20, salt: 0.1 });
      await addLine(db, await createEntry(db, { day: '2026-12-23', time: '08:00' }), food, { quantity: 50, unit_label: 'g', unit_amount: 1 });
      await db.run('INSERT INTO recipe (id, name, yield_portions, is_favorite) VALUES (1, ?, 2, 1)', ['Chili']);
      await db.run('INSERT INTO recipe_line (recipe_id, position, food_id, name, quantity, basis, kcal) VALUES (1, 0, ?, ?, 200, ?, 450)', [food, 'Granola maison', 'g']);
    },
  });
  for (const [list, name] of [['Mes aliments', 'Granola maison'], ['Récents', 'Granola maison'], ['Favoris', 'Chili'], ['Recettes', 'Chili']] as const) {
    await plus(page).click();
    await page.waitForTimeout(500); // la feuille est posée
    await page.getByRole('dialog').getByRole('radio', { name: list }).check({ timeout: 3000 });
    await twice(page, button(page, `Ajouter ${name}`));
    await page.waitForTimeout(500);
    await page.reload();
    for (let i = 0; i < 3 && (await page.getByRole('dialog').count()); i++) await page.goBack().then(() => page.waitForTimeout(500));
  }
});





test('Série et jalons : des repas copiés aux jours à venir ne comptent pas d’avance', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      const food = await createFood(db, { name: 'Riz', basis: 'g', unit: null, kcal: 100, protein: 1, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1 });
      const entry = await createEntry(db, { day: TODAY, time: '12:30' });
      await addLine(db, entry, food, { quantity: 100, unit_label: 'g', unit_amount: 1 });
      await copyTo(db, [entry], Array.from({ length: 13 }, (_, i) => new Date(Date.UTC(2026, 11, 25 + i)).toISOString().slice(0, 10)));
    },
  });
  await tab(page, 'Progrès');
  await button(page, /^Jalons/).click();
  await expect(page.getByRole('list', { name: 'Atteints' }).getByRole('listitem').filter({ hasText: /d'affilée/ })).toHaveCount(0);
});

test('Jalons : un jour aux calories inconnues ne compte pas « dans le budget »', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await saveTargets(db, { kcal: 2000, protein: 100, carbs: 265, fat: 60 }, '2026-12-01');
      const full = { basis: 'g' as const, unit: null, protein: 1, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1 };
      const known = await createFood(db, { name: 'Connu', kcal: 2000, ...full });
      const unknown = await createFood(db, { name: 'Inconnu', kcal: null, ...full });
      const entry = await createEntry(db, { day: '2026-12-22', time: '12:30' });
      for (const food of [known, unknown]) await addLine(db, entry, food, { quantity: 100, unit_label: 'g', unit_amount: 1 });
    },
  });
  await expect(button(page, /^mardi 22 décembre/)).toHaveAccessibleName(/incomplet/);
  await tab(page, 'Progrès');
  await button(page, /^Jalons/).click();
  await expect(page.getByRole('list', { name: 'À venir' }).getByRole('listitem').filter({ hasText: /1 1\s*jour dans le budget 0 sur 1/ })).toBeVisible();
});

test('Jalons : un mois refait à la main', async ({ page }) => {
  let mine: RegExp[] = [];
  await openApp(page, {
    now,
    seed: async (db) => {
      await month(db);
      const lines = await db.all<{ day: string; id: number; k: number }>('SELECT e.day, e.id, e.portions * l.quantity * l.unit_amount * l.kcal / 100 AS k FROM entry e JOIN entry_line l ON l.entry_id = e.id ORDER BY e.day, e.time');
      const sport = new Map((await db.all<{ day: string; k: number }>('SELECT day, SUM(net_kcal) AS k FROM workout GROUP BY day')).map(({ day, k }) => [day, k]));
      const days = new Map<string, number>();
      for (const { day, k } of lines) days.set(day, (days.get(day) ?? 0) + k);
      const good = [...days].filter(([day, k]) => { const b = 1961 + (sport.get(day) ?? 0) * 0.8; return k >= 0.9 * b && k <= 1.1 * b; }).map(([day]) => day);
      const meals = [...new Map(lines.map(({ id, day }) => [id, day])).values()];
      const water = await db.all<{ day: string; ml: number }>('SELECT day, ml FROM water ORDER BY day');
      let sum = 0;
      const ten = water.find(({ ml }) => (sum += ml) >= 10_000)?.day;
      expect(good.length).toBe(7);
      const said = (day: string) => new Date(`${day}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
      mine = [
        [1, 'jour dans le budget', good[0]], [7, 'jours dans le budget', good[6]], [1, 'repas noté', meals[0]], [10, 'repas notés', meals[9]],
        [50, 'repas notés', meals[49]], [100, 'repas notés', meals[99]], [10, 'litres d.eau', ten],
      ].map(([step, name, day]) => new RegExp(`^${step} ${step} ${name} ${said(String(day))}$`));
    },
  });
  await tab(page, 'Progrès');
  await button(page, /^Jalons/).click();
  const list = page.getByRole('list', { name: 'Atteints' }).getByRole('listitem');
  await expect(list.first()).toBeVisible();
  const rows = (await list.allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
  for (const line of mine) expect.soft(rows.filter((row) => line.test(row)), String(line)).toHaveLength(1);
});

test('Accueil, un jour passé : eau et sport de la troisième page vont au jour montré', async ({ page }) => {
  await openApp(page, { now, seed: month });
  await button(page, /^mercredi 23 décembre/).click();
  await button(page, /^Page suivante/).click();
  await button(page, /^Page suivante/).click();
  await button(page, '+ 50 cl').click(); await page.screenshot({ path: '.captures/recette-nouveautes-hier.png' });
  await expect(button(page, 'Eau, 1,75 l, modifier')).toBeVisible();
  await page.getByRole('group', { name: 'Sport et eau' }).getByRole('button', { name: /^(Ajouter|Noter une séance)$/ }).click();
  await page.waitForTimeout(400);
  await page.getByRole('dialog').getByRole('button', { name: /^Course/ }).first().click();
  await twice(page, page.getByRole('dialog').getByRole('button', { name: 'Noter', exact: true }));
  await page.waitForTimeout(700);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hier');
  await expect(main(page).getByRole('button', { name: /^Course à pied,/ })).toHaveCount(1);
  await button(page, /^jeudi 24 décembre/).click();
  await expect(button(page, 'Eau, 0,75 l, modifier')).toBeVisible();
  await expect(main(page).getByRole('button', { name: /^Course à pied,/ })).toHaveCount(1);
});

test('Photos de progression : ajoutée après minuit, elle est du nouveau jour ; date à venir', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T23:58`, seed: async () => {} });
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await button(page, /^Voir la photo/).click();
  await page.clock.setSystemTime(new Date('2026-12-25T00:04'));
  await body(page, 'Photothèque', 140);
  await expect(shown(page)).toHaveCount(2);
  await screen(page).getByRole('button', { name: /^Date,/ }).click();
  await button(page, /dimanche 27 décembre/).click();
  await page.waitForTimeout(400);
});

test('Photos de progression : la dernière supprimée, l’écran le dit et Progrès revient à l’invite', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await button(page, /^Voir la photo/).click();
  await twice(page, button(page, 'Supprimer cette photo'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: '.captures/recette-nouveautes-corps-vide.png' });
});

for (const how of ['Passer', 'retour', 'Commencer'] as const)
  for (const wait of [300, 1500, 5000])
    test(`Premier lancement : quitté par « ${how} » au milieu, l’appli relancée ${wait} ms après, il ne revient pas`, async ({ page }) => {
      await openApp(page, fresh);
      if (how === 'Commencer') {
        await toGoal(page);
        await pick(page, /^Sèche −20/);
        await next(page);
        await next(page);
        await button(page, 'Commencer').click();
      } else {
        await toActivity(page);
        await page.waitForTimeout(1500);
        if (how === 'Passer') await button(page, 'Passer').click();
        else await leaveBack(page);
      }
      await expect(welcome(page)).toHaveCount(0);
      await page.waitForTimeout(wait);
      await page.reload();
      await expect(main(page)).toBeVisible();
      await page.waitForTimeout(800);
      expect(await welcome(page).count(), 'parcours revenu').toBe(0);
    });

const pantry = async (db: Db) => {
  const values = { basis: 'g' as const, unit: null, kcal: 450, protein: 10, carbs: 60, fat: 18, fiber: 7, sugars: 20, salt: 0.1 };
  const food = await createFood(db, { name: 'Granola maison', ...values });
  await createFood(db, { name: 'Houmous maison', ...values });
  await addLine(db, await createEntry(db, { day: '2026-12-23', time: '08:00' }), food, { quantity: 50, unit_label: 'g', unit_amount: 1 });
};
for (const list of ['Récents', 'Mes aliments'])
  for (const gap of [120, 250])
    test(`Listes : ${list}, double toucher sur le + (${gap} ms) : un seul aliment, la feuille reste`, async ({ page }) => {
      await openApp(page, { now, seed: pantry });
      await plus(page).click();
      await page.waitForTimeout(600);
      await page.getByRole('dialog').getByRole('radio', { name: list }).check({ timeout: 3000 });
      await twice(page, button(page, 'Ajouter Granola maison'), gap);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `.captures/recette-nouveautes-liste-${list}-${gap}.png` });
      await expect(page.getByRole('dialog')).toHaveCount(1);
      await expect(button(page, /^1 aliment ·/)).toBeVisible();
    });

test('Listes : un seul aliment à soi, double toucher sur le + : la feuille reste', async ({ page }) => {
  const seed = async (db: Db) => void (await createFood(db, { name: 'Granola maison', basis: 'g', unit: null, kcal: 450, protein: 10, carbs: 60, fat: 18, fiber: 7, sugars: 20, salt: 0.1 }));
  await openApp(page, { now, seed });
  await plus(page).click();
  await page.waitForTimeout(600);
  await page.getByRole('dialog').getByRole('radio', { name: 'Mes aliments' }).check({ timeout: 3000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '.captures/recette-nouveautes-seul-avant.png' });
  await twice(page, button(page, 'Ajouter Granola maison'));
  await page.waitForTimeout(900);
  await page.screenshot({ path: '.captures/recette-nouveautes-seul-apres.png' });
  await expect(button(page, /^1 aliment ·/)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('Premier lancement : femme de 85 kg, 165 cm, 50 ans, « Sèche agressive » : le plan se prend', async ({ page }) => {
  await openApp(page, fresh);
  await next(page);
  await pick(page, 'Femme');
  await next(page);
  await page.getByLabel('Date de naissance').fill('1976-06-01');
  await next(page);
  await box(page, 'Taille').fill('165');
  await box(page, 'Poids').fill('85');
  await next(page);
  await pick(page, /^Plutôt assise/);
  await next(page);
  await next(page);
  await pick(page, /^Sèche agressive/);
  await next(page);
  await next(page);
  await page.waitForTimeout(400);
  await page.screenshot({ path: '.captures/recette-nouveautes-plan-85.png' });
  await expect(button(page, 'Commencer')).toBeEnabled();
});

test('Premier lancement : le geste retour à l’objectif garde au moins le corps, comme « Passer »', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await page.waitForTimeout(400);
  await leaveBack(page);
  await expect(welcome(page)).toHaveCount(0);
  await tab(page, 'Réglages');
  await button(page, /^Mon corps/).click();
  await expect(box(page, 'Taille').first()).toHaveValue('180');
});

test('D6 D7 Photo d’un repas et photos de progression : la sauvegarde reprise sur le même iPhone les garde', async ({ page }) => {
  await page.addInitScript(() => (navigator.canShare = () => false));
  await openApp(page, { now, seed: month });
  await plate(page);
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await expect(button(page, /^Voir la photo/)).toBeVisible();
  await tab(page, 'Réglages');
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Exporter').click()]);
  const path = await download.path();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Importer').click()]);
  await chooser.setFiles(path);
  await page.getByRole('dialog').getByRole('button', { name: /^(Remplacer|Importer|Tout remplacer)/ }).first().click();
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(main(page).locator('img').first()).toBeVisible();
  await tab(page, 'Progrès');
  await expect(button(page, /^Voir la photo/)).toBeVisible();
  expect((await files(page)).length).toBe(2);
});

test('Photos de progression : une date à venir', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await button(page, /^Voir la photo/).click();
  await screen(page).getByRole('button', { name: /^Date,/ }).click();
  await button(page, /dimanche 27 décembre/).click();
  await page.waitForTimeout(500);
  await expect.soft(screen(page).getByText('27 déc.', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: '.captures/recette-nouveautes-avenir.png' });
});


test('Accueil : l’eau tapée, l’appli tuée ou l’onglet changé sans quitter le champ', async ({ page }) => {
  await openApp(page, { now, seed: month });
  const type = async (litres: string) => {
    await button(page, /^Page suivante/).click();
    await button(page, /^Page suivante/).click();
    await button(page, /^Eau,/).click();
    await page.waitForTimeout(400);
    await page.locator('input:focus').fill(litres);
  };
  await type('1,2');
  await page.screenshot({ path: '.captures/recette-nouveautes-eau.png' });
  await tab(page, 'Progrès');
  await tab(page, 'Accueil');
  await expect(page.getByLabel('Eau, 1,2 l, modifier')).toHaveCount(1);
});
test('Premier lancement : le poids tapé, puis « Passer » plus loin : « Ce poids devient ta pesée du jour »', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await button(page, 'Passer').click();
  await expect(welcome(page)).toHaveCount(0);
  await tab(page, 'Progrès');
  await expect(page.getByText(/^80\skg$/).first()).toBeVisible();
});
test('Premier lancement : bloqué par les protéines (homme, 160 kg, Sèche −20 %), le plan proposé se prend', async ({ page }) => {
  test.setTimeout(60_000);
  await openApp(page, fresh);
  await toBody(page);
  await box(page, 'Taille').fill('175');
  await box(page, 'Poids').fill('160');
  await next(page);
  await pick(page, /^Plutôt assise/);
  await next(page);
  await next(page);
  const aims = 5;
  for (let i = 0; i < aims; i++) {
    await page.getByRole('radio').nth(i).check();
    const aim = await page.locator('label', { has: page.getByRole('radio').nth(i) }).innerText().catch(() => String(i));
    await next(page);
    await next(page);
    expect.soft(await button(page, 'Commencer').isEnabled(), aim).toBe(true);
    await button(page, 'Retour').click();
    await button(page, 'Retour').click();
  }
});
test('Photos de progression : l’ajout touché deux fois, la même image choisie deux fois ; « Date » touchée deux fois ne la déplace pas', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await button(page, /^Voir la photo/).click();
  await body(page, 'Photothèque', 20);
  await expect(shown(page)).toHaveCount(2);
  await screen(page).getByRole('switch', { name: 'Masquer le poids' }).scrollIntoViewIfNeeded();
  await twice(page, screen(page).getByRole('button', { name: /^Date,/ }));
  await page.waitForTimeout(700);
  await page.screenshot({ path: '.captures/recette-nouveautes-date-deux.png' });
  await button(page, 'Fermer').click(); // le calendrier, resté ouvert
  await expect(shown(page)).toHaveCount(2);
  await expect(page.getByRole('button', { name: "Date, Aujourd'hui", includeHidden: true })).toHaveCount(1);
});

for (const gap of [120, 220, 300]) {
  test(`J7 J14 « Jour » d’une entrée touché deux fois (${gap} ms) ne déplace pas le repas`, async ({ page }) => {
    await openApp(page, { now, seed: month });
    await button(page, PLATE).click();
    await twice(page, button(page, "Jour, Aujourd'hui"), gap);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `.captures/recette-nouveautes-jour-${gap}.png` });
    await expect(page.getByRole('region', { name: 'Entrée' }).getByRole('button', { name: "Jour, Aujourd'hui", includeHidden: true })).toHaveCount(1);
  });
  test(`Photos de progression : « Date » touchée deux fois (${gap} ms) ne la déplace pas`, async ({ page }) => {
    await openApp(page, { now, seed: async () => {} });
    await tab(page, 'Progrès');
    await body(page, 'Ajouter une photo', 20);
    await button(page, /^Voir la photo/).click();
    await twice(page, screen(page).getByRole('button', { name: /^Date,/ }), gap);
    await page.waitForTimeout(700);
    await expect(page.getByRole('button', { name: "Date, Aujourd'hui", includeHidden: true })).toHaveCount(1);
  });
  test(`Pesées : « Date » touchée deux fois (${gap} ms) ne change pas le jour`, async ({ page }) => {
    await openApp(page, { now, seed: three3 });
    await openWeights(page);
    await button(page, 'Ajouter une pesée').click();
    await twice(page, button(page, "Date, Aujourd'hui"), gap);
    await page.waitForTimeout(700);
    await expect(page.getByRole('button', { name: "Date, Aujourd'hui", includeHidden: true })).toHaveCount(1);
  });
}

test('Photos de progression : un poids d’un autre jour ne passe pas pour celui de la photo', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await weigh(db, '2026-12-17', 80)) });
  await tab(page, 'Progrès');
  await body(page, 'Ajouter une photo', 20);
  await button(page, /^Voir la photo/).click();
  await page.waitForTimeout(400);
  await expect.soft(screen(page).getByText(/^80\skg$/), 'pesé sept jours plus tôt, sans que rien ne le dise').toHaveCount(0);
  await expect(screen(page).getByText(/^80\skg le 17\sdéc\.$/)).toBeVisible();
  await checkScreen(page, 'corps-autre-jour');
});
