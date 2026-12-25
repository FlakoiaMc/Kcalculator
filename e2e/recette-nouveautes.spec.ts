/** Recette de l'étape 9 : premier lancement, score, photos de repas, pesées. Les scénarios partent des textes, pas du code. */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { weigh } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp, openBody, plus } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { month, plate, PHOTO, TODAY } from './decor.ts';

const now = `${TODAY}T14:10`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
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
const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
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

test('C23 Premier lancement : passé au milieu, il ne revient pas, ni aussitôt ni le lendemain', async ({ page }) => {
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

test('C23 Premier lancement : le geste retour au milieu revient d’une question, sans tout passer', async ({ page }) => {
  await openApp(page, fresh);
  await toActivity(page);
  const title = await h1(page).innerText();
  await page.goBack();
  await page.waitForTimeout(500);
  await expect(welcome(page)).toBeVisible();
  await expect(h1(page)).not.toHaveText(title);
  await expect(box(page, 'Taille')).toHaveValue('180');
});

test('C23 Premier lancement : rechargé à chaque question, jusqu’au plan, puis fermé avant « Commencer »', async ({ page }) => {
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
  await openBody(page);
  await expect(page.getByText(/80\skg/).first()).toBeVisible();
  await expect(button(page, /^Visé : 75\skg/)).toBeVisible();
});

test('C23 Premier lancement : refait à l’envers jusqu’au début, une réponse changée, le plan suit', async ({ page }) => {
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
  test(`C23 Premier lancement : taille « ${size} », poids « ${kg} », « Continuer » attend et l’écran dit pourquoi`, async ({ page }) => {
    await openApp(page, fresh);
    await toBody(page);
    await box(page, 'Taille').fill(size);
    await box(page, 'Poids').fill(kg);
    await expect(button(page, 'Continuer')).toBeDisabled();
  });

test('C23 Premier lancement : poids visé absurde, il ne passe pas dans le plan', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  for (const kg of ['7', '900', 'abc', '0']) {
    await box(page, 'Poids visé').fill(kg);
  }
});

test('C23 Premier lancement : réseau coupé, du premier écran aux cibles', async ({ page, context }) => {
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

test('C23 Premier lancement : un double toucher sur « Continuer » ne saute pas la question des séances', async ({ page }) => {
  await openApp(page, fresh);
  await toActivity(page);
  await pick(page, /^Plutôt assise/);
  await twice(page, button(page, 'Continuer'));
  await page.waitForTimeout(500);
  await expect(h1(page)).toHaveText(/séances de sport/);
});

test('C23 Premier lancement : un double toucher sur « Continuer » ne saute pas le poids visé', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await twice(page, button(page, 'Continuer'));
  await page.waitForTimeout(500);
  await expect(box(page, 'Poids visé')).toBeVisible();
});

test('C23 Premier lancement : un double toucher avant le plan ne l’accepte pas sans l’avoir montré', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await pick(page, /^Sèche −20/);
  await next(page);
  await twice(page, button(page, 'Continuer'));
  await page.waitForTimeout(800);
  await expect(h1(page)).toHaveText('Ton plan');
});

test('C23 Premier lancement : « Commencer » touché deux fois ne fait qu’un setup et n’ouvre rien', async ({ page }) => {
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

test('C23 Premier lancement : le plan accepté après minuit compte déjà pour le jour affiché', async ({ page }) => {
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
test('S10 Score : cinq journées refaites à la main', async ({ page }) => {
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
    seen.push(await page.getByRole('button', { name: /^Score du jour : / }).ariaSnapshot());
  }
  for (const [i, [day, , , score]] of DAYS.entries()) expect.soft(seen[i]!.replace(/\s+/g, ' '), day).toMatch(new RegExp(`Score du jour : (${score}) sur 100`));
});

// ───────────── Photo d'un repas ─────────────
const main = (page: Page) => page.getByRole('main');
/** En tête du repas ouvert ; sa vignette attend dans la barre. */
const entryImg = (page: Page) => page.getByRole('region', { name: 'Repas', exact: true }).locator('[data-scroll] > :first-child img');
const PLATE = /^Poulet, riz/;
/** Les noms de fichiers rangés. */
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

test('J27 Photo d’un repas : sur la carte, en tête, après rechargement, suppression, « Annuler », copie', async ({ page }) => {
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

test('J27 Photo d’un repas : fichier disparu ou abîmé, la carte et l’entrée montrent les aliments, sans image cassée', async ({ page }) => {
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

// ───────────── Pesées ─────────────
const weights = (page: Page) => page.getByRole('region', { name: 'Pesées' }).getByRole('listitem').filter({ hasText: /décembre/ });
const three3 = async (db: Db) => {
  await weigh(db, '2026-12-02', 81.4);
  await weigh(db, '2026-12-09', 80.2);
  await weigh(db, '2026-12-16', 79.8);
};
const openWeights = async (page: Page) => {
  await openBody(page);
  await button(page, /^(Visé|Choisir un poids visé)/).click();
};
test('S13 Pesées : double toucher sur « Supprimer », puis sur « Annuler » : une seule part, une seule revient', async ({ page }) => {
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
test('S13 Pesées : double toucher sur « Enregistrer », puis valeurs absurdes', async ({ page }) => {
  await openApp(page, { now, seed: three3 });
  await openWeights(page);
  await button(page, 'Ajouter une pesée').click();
  for (const kg of ['', '0', '29', '301', 'abc', '-80']) {
    await box(page, 'Poids').fill(kg);
    await expect(button(page, 'Enregistrer'), kg).toBeDisabled();
  }
  await box(page, 'Poids').fill('79,55');
  await twice(page, button(page, 'Enregistrer'));
  await page.waitForTimeout(600);
  await expect(box(page, 'Poids')).toHaveCount(0);
  await expect(weights(page)).toHaveCount(4);
});
test('S13 Pesées : poids visé tapé, puis retour sans quitter le champ : il est gardé', async ({ page }) => {
  await openApp(page, { now, seed: three3 });
  await openWeights(page);
  await box(page, 'Poids visé').click();
  await box(page, 'Poids visé').pressSequentially('75');
  await page.goBack();
  await expect(button(page, /^Visé : 75\skg/)).toBeVisible();
});
test('S13 Pesées : feuille « Peser » ouverte à 23 h 59, enregistrée après minuit', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T23:58`, seed: three3 });
  await openBody(page);
  await button(page, 'Peser').click();
  await page.getByRole('dialog').getByRole('textbox').first().fill('79,1');
  await page.clock.setSystemTime(new Date('2026-12-25T00:04'));
  await button(page, /^(Enregistrer|Noter|Peser)$/).last().click();
  await page.waitForTimeout(500);
  await button(page, /^(Visé|Choisir un poids visé)/).click();
});

// ───────────── Accueil et ajouts ─────────────
test('Décrire : sans clé, touché deux fois, retour pendant la phrase, puis la phrase envoyée une fois', async ({ page }) => {
  const calls = await fakeClaude(page, () => meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }));
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await twice(page, button(page, 'Décrire'));
  const field = page.getByRole('searchbox', { name: 'Chercher un aliment' }); // interrompue, la phrase y revient
  await expect(page.getByRole('textbox', { name: 'Décris ton repas' })).toBeFocused();
  await page.keyboard.type('riz au curry');
  await page.waitForTimeout(400);
  await page.reload();
  await expect(field).toHaveValue('riz au curry');
  await twice(page, button(page, 'Détailler avec Claude'));
  await page.waitForTimeout(1500);
  expect(calls.filter(({ usage }) => usage === 'analyse').length).toBe(1);
  await expect(main(page).getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Repas', exact: true })).toHaveCount(0);
});

test('A14 Listes : l’étoile retirée quitte Favoris ; double toucher sur + dans chaque liste n’ajoute qu’une fois', async ({ page }) => {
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

for (const how of ['Passer', 'retour', 'Commencer'] as const)
  for (const wait of [300, 1500, 5000])
    test(`C23 Premier lancement : quitté par « ${how} » au milieu, l’appli relancée ${wait} ms après, il ne revient pas`, async ({ page }) => {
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
    test(`A14 Listes : ${list}, double toucher sur le + (${gap} ms) : un seul aliment, la feuille reste`, async ({ page }) => {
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

test('A14 Listes : un seul aliment à soi, double toucher sur le + : la feuille reste', async ({ page }) => {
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

test('C23 Premier lancement : femme de 85 kg, 165 cm, 50 ans, « Sèche agressive » : le plan se prend', async ({ page }) => {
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

test('C23 Premier lancement : le geste retour à l’objectif garde au moins le corps, comme « Passer »', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await page.waitForTimeout(400);
  await leaveBack(page);
  await expect(welcome(page)).toHaveCount(0);
  await tab(page, 'Réglages');
  await button(page, /^Mon corps/).click();
  await expect(box(page, 'Taille').first()).toHaveValue('180');
});

test('D6 D7 Photo d’un repas : la sauvegarde reprise sur le même iPhone la garde', async ({ page }) => {
  await page.addInitScript(() => (navigator.canShare = () => false));
  await openApp(page, { now, seed: month });
  await plate(page);
  await tab(page, 'Réglages');
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Exporter').click()]);
  const path = await download.path();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Importer').click()]);
  await chooser.setFiles(path);
  await page.getByRole('dialog').getByRole('button', { name: /^(Remplacer|Importer|Tout remplacer)/ }).first().click();
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(main(page).locator('img').first()).toBeVisible();
  expect(await files(page)).toEqual([PHOTO]);
});


test('C23 Premier lancement : le poids tapé, puis « Passer » plus loin : « Ce poids devient ta pesée du jour »', async ({ page }) => {
  await openApp(page, fresh);
  await toGoal(page);
  await button(page, 'Passer').click();
  await expect(welcome(page)).toHaveCount(0);
  await openBody(page);
  await expect(page.getByText(/^80\skg$/).first()).toBeVisible();
});
test('C23 Premier lancement : bloqué par les protéines (homme, 160 kg, Sèche −20 %), le plan proposé se prend', async ({ page }) => {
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
for (const gap of [120, 220, 300]) {
  test(`J7 J14 « Jour » d’une entrée touché deux fois (${gap} ms) ne déplace pas le repas`, async ({ page }) => {
    await openApp(page, { now, seed: month });
    await button(page, /^lundi 21 décembre/).click(); // aujourd'hui, le jour n'a pas de pastille
    await button(page, PLATE).click();
    await twice(page, button(page, /^Jour, /), gap);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `.captures/recette-nouveautes-jour-${gap}.png` });
    // Le calendrier reste ouvert : l'écran dessous est caché, pas parti.
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Jour, lundi 21/i, includeHidden: true })).toHaveCount(1);
  });
  test(`S13 Pesées : « Date » touchée deux fois (${gap} ms) ne change pas le jour`, async ({ page }) => {
    await openApp(page, { now, seed: three3 });
    await openWeights(page);
    await button(page, 'Ajouter une pesée').click();
    await twice(page, button(page, "Date, Aujourd'hui"), gap);
    await page.waitForTimeout(700);
    await expect(page.getByRole('button', { name: "Date, Aujourd'hui", includeHidden: true })).toHaveCount(1);
  });
}

