import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** L'attente sur l'accueil : une entrée sans ligne, et où en est son analyse (I12, I16). */
const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const now = `${TODAY}T18:40`;

const target = (db: Db) => saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, YESTERDAY);

async function rice(db: Db, day: string, time: string, needsReview = 0) {
  const id = await createEntry(db, { day, time });
  const food = await db.get<{ id: number }>("SELECT id FROM food WHERE source_code = '9104'");
  await addFood(db, id, food!.id, { quantity: 100, unit_label: 'g', unit_amount: 1 }, needsReview ? 'seen' : 'user');
  await db.run('UPDATE entry SET needs_review = ? WHERE id = ?', [needsReview, id]);
}

/** Une entrée sans ligne et son analyse, dans l'état voulu. */
async function pending(db: Db, name: string, time: string, state: string, error: string | null = null, day = TODAY) {
  const id = await createEntry(db, { day, time, name });
  await db.run('INSERT INTO analysis (entry_id, kind, input_text, state, error, started_at) VALUES (?, ?, ?, ?, ?, ?)', [
    ...[id, 'text', name, state, error],
    state === 'running' ? '2026-12-24T17:39:50Z' : null,
  ]);
}

/** Une clé, mais pas de réseau : sans clé, la file déclarerait l'analyse ratée. */
async function offline(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('kcal.key', 'sk-ant-essai');
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
  });
  await page.route('https://api.anthropic.com/**', (route) => route.abort());
}
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name });

test('I12 sans réseau, une carte en attente le dit, sans calories ; « 1 repas en attente » l’ouvre', async ({ page }) => {
  await offline(page);
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      await rice(db, TODAY, '12:30', 1);
      await pending(db, 'couscous royal', '13:00', 'waiting');
    },
  });
  await expect(card(page, 'couscous royal')).toHaveText(/^(?:🍽️)?couscous royal\s*13:00\s*En attente du réseau$/);
  await expect(button(page, 'couscous royal, 13:00, En attente du réseau')).toBeVisible();
  // J19 : ce repas manque au total. I9 : celui de l'IA garde son « ≈ ».
  await expect(page.locator('section').filter({ hasText: /^Midi/ })).toHaveText(/^Midiau moins 155\skcal/);
  await expect(button(page, 'au plus 1 806 kcal restantes')).toBeVisible();
  await expect(card(page, 'Riz blanc')).toContainText('≈');
  await checkScreen(page, 'attente-reseau');
  await button(page, 'Plus : couscous royal').click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveText(['Supprimer']);
  await page.keyboard.press('Escape');
  await button(page, '1 repas en attente').click();
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('couscous royal');
});

test('I12 une analyse ratée le dit sur sa carte ; plusieurs repas en attente se comptent', async ({ page }) => {
  await offline(page);
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      await pending(db, 'une chaise', '08:00', 'failed', 'Aucun aliment sur cette photo.');
      await pending(db, 'tajine', '12:00', 'waiting');
    },
  });
  await expect(card(page, 'une chaise')).toContainText('Analyse ratée');
  await expect(card(page, 'tajine')).toContainText('En attente du réseau');
  await expect(page.locator('section').first()).toHaveText(/^Matin\?\skcal/);
  await checkScreen(page, 'attente-ratee');
  await button(page, '2 repas en attente').click();
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('une chaise');
});

test('I12 avec du réseau, la carte dit « Analyse en cours », puis se remplit', async ({ page }) => {
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  await fakeClaude(page, async ({ usage }) => {
    if (usage !== 'analyse') return { choix: [] };
    await asked;
    return meal({ nom: 'riz blanc', termes: ['riz blanc cuit'], etat: 'cuit', grammes: 150 });
  });
  await openApp(page, { now, seed: async (db) => void (await target(db), await pending(db, 'bol de riz', '12:30', 'waiting')) });
  await expect(card(page, 'bol de riz')).toContainText('Analyse en cours');
  answer();
  await expect(card(page, 'bol de riz')).toContainText(/\d\skcal/);
  await expect(button(page, '1 repas en attente')).toBeHidden();
});

test('I16 « Copier d’hier » laisse l’entrée en attente, et le dit', async ({ page }) => {
  await offline(page);
  await openApp(page, {
    now,
    seed: async (db) => {
      await target(db);
      await rice(db, YESTERDAY, '08:00');
      await rice(db, YESTERDAY, '12:30');
      await pending(db, 'couscous royal', '19:00', 'waiting', null, YESTERDAY);
    },
  });
  await button(page, "Copier d'hier").click();
  await expect(page.getByText('2 entrées copiées, 1 en attente laissée')).toBeVisible();
  await expect(page.locator('main').getByRole('listitem')).toHaveCount(2);
});
