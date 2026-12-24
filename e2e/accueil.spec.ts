import { expect, test, type Page } from '@playwright/test';
import type { FoodInput } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry, type NewEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** L'accueil : ce qu'il montre d'un jour, et ce qu'il fait d'un toucher. */
const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const now = `${TODAY}T18:40`;
const TARGET = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const LUNCH = 'Oeuf cru, riz blanc, tomate sans précision';

const target = (db: Db, change = {}) => saveTargets(db, { ...TARGET, ...change }, YESTERDAY);

/** Une entrée de fiches Ciqual : [code, grammes]. */
async function eat(db: Db, entry: NewEntry, ...foods: [string, number][]): Promise<number> {
  const id = await createEntry(db, entry);
  for (const [code, quantity] of foods) {
    const food = await db.get<{ id: number }>('SELECT id FROM food WHERE source_code = ?', [code]);
    await addFood(db, id, food!.id, { quantity, unit_label: 'g', unit_amount: 1 });
  }
  return id;
}
/** 396 kcal, P 18, G 54, L 11 : l'exemple du PRD. */
const lunch = (db: Db, day: string, time = '12:30') => eat(db, { day, time }, ['22000', 100], ['9104', 150], ['20385', 120]);

/** Une fiche personnelle, ajoutée à une entrée. */
async function own(db: Db, entryId: number, values: Partial<FoodInput> & { name: string }, quantity = 100) {
  const food = await createFood(db, { ...NOTHING, basis: 'g', unit: null, ...values });
  return addFood(db, entryId, food, { quantity, unit_label: 'g', unit_amount: 1 });
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const title = (page: Page) => page.getByRole('heading', { level: 1 });
const card = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const macros = (page: Page, text: string) => expect(page.getByText(text, { exact: true })).toBeVisible();

test('J9 le journal range les entrées par repas puis par heure, avec le total de chaque repas', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      // Notés dans le désordre ; le premier porte un repas choisi à la main.
      await eat(db, { day: TODAY, time: '16:00', meal: 'lunch', name: 'Riz du soir' }, ['9104', 100]);
      await lunch(db, TODAY);
      await eat(db, { day: TODAY, time: '08:10', name: 'Riz au lait', needs_review: 1 }, ['9104', 100]);
      await db.run('UPDATE entry SET needs_review = 1 WHERE name = ?', ['Riz au lait']);
    },
  });
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Petit-déjeuner', 'Déjeuner']);
  const meals = page.getByRole('listitem').getByRole('button', { name: /kilocalories/ });
  await expect(meals).toHaveCount(3);
  for (const [i, text] of ['Riz au lait', LUNCH, 'Riz du soir'].entries()) await expect(meals.nth(i)).toHaveAccessibleName(new RegExp(`^${text}, `));
  await expect(meals.first()).toContainText('≈');
  await expect(page.locator('section').nth(1)).toHaveText(/^Déjeuner551\skcal/);
  await expect(card(page, 'Riz au lait')).toHaveAccessibleName(/^Riz au lait, 08:10, 155 kilocalories, quantités à vérifier$/);
  await checkScreen(page, 'accueil-normal');
  await card(page, LUNCH).click();
  await expect(button(page, 'Retour')).toBeVisible();
});

test('J11 toucher le grand chiffre bascule reste et mangé, macros comprises ; le choix survit au rechargement', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, TODAY)) });
  await expect(button(page, '1 961 − 396')).toBeVisible();
  await macros(page, '174 g');
  await button(page, '1 565 kcal restantes').click();
  await expect(button(page, '396 kcal mangées')).toBeVisible();
  await macros(page, '18 / 192 g');
  await macros(page, '54 / 136 g');
  await macros(page, '11 / 72 g');
  await page.reload();
  await button(page, '396 kcal mangées').click();
  await expect(button(page, '1 565 kcal restantes')).toBeVisible();
  await button(page, '1 961 − 396').click();
  await expect(page.getByRole('region', { name: 'Cibles' })).toBeVisible();
});

test('J19 chaque nombre compte ses propres inconnues ; « 1 ligne à compléter » ouvre l’entrée', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      const id = await lunch(db, TODAY);
      await own(db, id, { name: 'Barre du placard', protein: 10, carbs: 20 });
      await eat(db, { day: TODAY, time: '08:00' }, ['9104', 100]);
      await own(db, await createEntry(db, { day: TODAY, time: '16:30' }), { name: 'Biscuit', kcal: 100 });
    },
  });
  await expect(button(page, 'au plus 1 310 kcal restantes')).toBeVisible();
  await expect(card(page, LUNCH)).toHaveAccessibleName(`${LUNCH}, 12:30, au moins 396 kilocalories`);
  await expect(card(page, LUNCH)).toContainText(/Protéines 28\sg\s*Glucides 74\sg\s*Lipides au moins 11\sg/);
  await expect(card(page, 'Biscuit')).toContainText(/Protéines \?\sg\s*Glucides \?\sg\s*Lipides \?\sg/);
  await expect(page.locator('section').nth(1)).toHaveText(/^Déjeunerau moins 396\skcal/);
  await expect(page.getByRole('group', { name: 'Calories et macros' }).getByText('au plus', { exact: true })).toHaveCount(4); // calories comprises
  await checkScreen(page, 'accueil-inconnue');
  await button(page, '1 ligne à compléter').click();
  await expect(button(page, 'Retour')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Quantité' })).toBeVisible();
});

test('partie 6 budget dépassé : « de trop », sans autre commentaire', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db, { kcal: 276, protein: 10, carbs: 41, fat: 8 });
      await lunch(db, TODAY);
    },
  });
  await expect(button(page, '120 de trop')).toBeVisible();
  await macros(page, '8 g');
  await expect(page.getByText('de trop', { exact: true })).toHaveCount(4); // les calories et les trois macros
  await checkScreen(page, 'accueil-depasse');
});

test('partie 6 sans cible : ce qui est mangé, et « Choisir mes cibles »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await lunch(db, TODAY)) });
  await expect(button(page, '396 kcal mangées')).toBeVisible();
  await macros(page, '18 g');
  await checkScreen(page, 'accueil-sans-cible');
  await button(page, 'Choisir mes cibles').click();
  await expect(page.getByRole('region', { name: 'Cibles' })).toBeVisible();
});

test('J17 « Copier d’hier » remplit un jour vide, s’annule, et ne se propose que si la veille a une entrée', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      await lunch(db, YESTERDAY);
      await eat(db, { day: YESTERDAY, time: '08:00' }, ['9104', 100]);
    },
  });
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await expect(button(page, '1 961 kcal restantes')).toBeVisible();
  await checkScreen(page, 'accueil-vide');
  await button(page, "Copier d'hier").click();
  await expect(page.getByText('2 entrées copiées')).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveText([/08:00/, /12:30/]);
  await button(page, 'Annuler').click();
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await button(page, /^mardi 22 décembre/).click();
  await expect(title(page)).toHaveText('mardi 22 décembre');
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await expect(button(page, "Copier d'hier")).toHaveCount(0);
});

test('J18 l’appui long note à nouveau, aujourd’hui et à l’heure du moment, sans quitter le jour affiché', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, YESTERDAY)) });
  await button(page, /^mercredi 23 décembre/).click();
  await expect(title(page)).toHaveText('Hier');
  await card(page, LUNCH).click({ delay: 600 });
  await button(page, 'Noter à nouveau').click();
  await expect(page.getByText(/^Noté aujourd'hui à 18:4\d\.$/)).toBeVisible();
  await expect(title(page)).toHaveText('Hier');
  await button(page, /^jeudi 24 décembre/).click();
  await expect(page.locator('section')).toHaveText(/^Dîner396\skcal.*18:4/);
});

test('J15 ⋯ supprime une entrée tout de suite ; « Annuler » la rétablit', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, TODAY)) });
  await button(page, `Plus : ${LUNCH}`).click();
  await button(page, 'Supprimer').click();
  await expect(page.getByText('Entrée supprimée')).toBeVisible();
  await expect(button(page, '1 961 kcal restantes')).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(button(page, '1 565 kcal restantes')).toBeVisible();
  await expect(card(page, LUNCH)).toBeVisible();
});

test('J10 changer de jour change le titre, les chiffres et le journal ensemble', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, YESTERDAY)) });
  await expect(title(page)).toHaveText("Aujourd'hui");
  // Chaque état affiché, même un instant : le titre, puis le grand chiffre et le nombre d'entrées.
  await page.evaluate(() => {
    const seen = ((window as unknown as { seen: string[] }).seen = [] as string[]);
    const look = () => {
      const number = document.querySelector('main button[style]')?.getAttribute('aria-label')?.replace(/\s/g, ' ');
      seen.push([document.querySelector('h1')?.textContent, number, document.querySelectorAll('main li').length].join(' | '));
    };
    new MutationObserver(look).observe(document.querySelector('main')!, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  await button(page, /^mercredi 23 décembre/).click();
  await expect(card(page, LUNCH)).toBeVisible();
  const seen = await page.evaluate(() => [...new Set((window as unknown as { seen: string[] }).seen)]);
  const allowed = ["Aujourd'hui | 1 961 kcal restantes | 0", 'Hier | 1 565 kcal restantes | 1'];
  expect(seen.filter((state) => !allowed.includes(state))).toEqual([]);
  expect(seen).toContain(allowed[1]);
  // Le titre ouvre le calendrier.
  await button(page, 'Hier').click();
  await page.getByRole('dialog').getByRole('button', { name: 'mardi 1er décembre' }).click();
  await expect(title(page)).toHaveText('mardi 1er décembre');
});

test('D5 au retour au premier plan le lendemain, l’accueil passe à aujourd’hui', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await target(db), await lunch(db, TODAY)) });
  await expect(card(page, LUNCH)).toBeVisible();
  await page.clock.setSystemTime(new Date('2026-12-25T07:00'));
  await page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Rien noté.')).toBeVisible();
  await expect(title(page)).toHaveText("Aujourd'hui");
  await expect(button(page, /^vendredi 25 décembre/)).toHaveAttribute('aria-pressed', 'true');
});

test('partie 16 des noms très longs et de grands nombres tiennent à l’écran', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db, { kcal: 12000, protein: 900, carbs: 1065, fat: 460 });
      const name = 'Gratin dauphinois de ma tante aux pommes de terre anticonstitutionnellement fondantes, deuxième service';
      const id = await eat(db, { day: TODAY, time: '12:30', name, needs_review: 1 }, ['9104', 3000]);
      await db.run('UPDATE entry SET needs_review = 1');
      await own(db, id, { name: 'Crème', fat: 30 }, 300);
      await db.run('UPDATE entry SET needs_review = 1');
    },
  });
  await expect(page.getByText(/fondantes, deuxième service/)).toBeVisible();
  await checkScreen(page, 'accueil-long');
});
