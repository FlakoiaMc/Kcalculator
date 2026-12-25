import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import type { Db } from '../src/db/db.ts';
import { recordCall } from '../src/db/spending.ts';
import { openApp } from './app.ts';
import { fakeClaude } from './claude.ts';
import { checkScreen } from './ecran.ts';

const TODAY = '2026-12-25';
const now = `${TODAY}T12:30`;
const card = (page: Page) => page.getByRole('region', { name: 'Dépense Claude' });
const goSettings = (page: Page) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name: 'Réglages' }).click();
/** Touche la barre du jour : sa place dans le dessin, de 0 à 1. */
const touch = async (page: Page, x: number) => {
  const plot = card(page).locator('[class*=plot]');
  await plot.scrollIntoViewIfNeeded();
  const { width, height } = (await plot.boundingBox())!;
  await plot.click({ position: { x: x * width, y: height / 2 } });
};

const call = (db: Db, back: number, purpose: string, input: number, output: number, model = 'claude-sonnet-5-6') =>
  recordCall(db, { day: addDays(TODAY, -back), at: `${addDays(TODAY, -back)}T11:00:00.000Z`, purpose, model, input, output });

/** Trente jours d'appels : photos relues, phrases, une étiquette ; un jour sur six sans rien, et un vieil appel. */
async function thirty(db: Db): Promise<void> {
  await call(db, 60, 'photo', 500_000, 0);
  for (let back = 29; back >= 0; back--) {
    if (back % 6 === 5) continue;
    for (let i = 0; i <= back % 3; i++) {
      await call(db, back, 'photo', 3200, 1500);
      await call(db, back, 'check', 3600, 1100);
    }
    await call(db, back, 'text', 1500, 400, 'claude-haiku-5-5');
    if (back === 0) await call(db, back, 'label', 2000, 300);
  }
}

test('I19 la dépense se voit par jour, par période, et une barre dit son jour, son prix et ses appels', async ({ page }) => {
  await fakeClaude(page, () => ({ raw: {} }));
  await openApp(page, { now, seed: thirty });
  await goSettings(page);
  // 45 photos à 0,0214 et leurs 45 vérifications à 0,0182, 25 phrases à 0,00035, une étiquette à 0,007.
  await expect(card(page)).toContainText('1,80\u00a0$');
  await expect(card(page)).toContainText('sur 30\u00a0jours, 116\u00a0appels');
  await expect(card(page)).toContainText("Compté par l'appli à chaque réponse. La facture d'Anthropic fait foi.");
  await expect(card(page).getByRole('link')).toHaveAttribute('href', 'https://platform.claude.com/spending/billing');
  await expect(card(page).getByRole('row', { name: /vendredi 25 décembre 0,05.\$ 4.*1 photo.*1 vérification.*1 phrase.*1 étiquette/ })).toHaveCount(1);

  const bars = card(page).locator('[class*=usd]');
  await expect(bars, 'une barre par jour qui a coûté').toHaveCount(25);
  await expect(bars.last(), 'le gris des repères (E3)').toHaveCSS('background-color', 'rgb(107, 98, 113)');

  await card(page).scrollIntoViewIfNeeded();
  await touch(page, 0.99);
  const bubble = card(page).locator('[class*=bubble]');
  await expect(bubble).toContainText('0,05\u00a0$');
  await expect(bubble).toContainText("Aujourd'hui");
  await expect(bubble).toContainText('4\u00a0appels');
  await expect(bubble).toContainText('1\u00a0étiquette');
  const total = (await card(page).getByText('sur 30\u00a0jours, 116\u00a0appels').boundingBox())!;
  expect((await bubble.boundingBox())!.y, 'le total reste lisible').toBeGreaterThan(total.y + total.height);
  await checkScreen(page, 'depense-pleine');
  await touch(page, 24.5 / 30);
  await expect(bubble).toContainText('Aucun appel');

  await card(page).getByRole('radio', { name: '90\u00a0j', exact: true }).check();
  await expect(card(page)).toContainText('2,80\u00a0$');
  await expect(bubble).toHaveCount(0);
  await checkScreen(page, 'depense-90');
  await card(page).getByRole('radio', { name: '7\u00a0j', exact: true }).check();
  await expect(card(page)).toContainText('sur 7\u00a0jours');
  await checkScreen(page, 'depense-7');
});

test('I19 I20 I21 I22 le frigo, les traductions et les liens se comptent sous leur nom', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await call(db, 0, 'fridge', 6000, 2000);
      await call(db, 0, 'translation', 900, 700, 'claude-haiku-5-5');
      await call(db, 0, 'translation', 900, 700, 'claude-haiku-5-5');
      await call(db, 0, 'link', 20_000, 900, 'claude-haiku-5-5');
    },
  });
  await goSettings(page);
  // 0,032 pour le frigo, 0,0009 pour les deux traductions, 0,0025 pour le lien.
  await expect(card(page)).toContainText('0,04\u00a0$');
  await expect(card(page).getByRole('row', { name: /vendredi 25 décembre 0,04.\$ 4 : 1.frigo, 2.traductions, 1.lien/ })).toHaveCount(1);
});

test('I19 un modèle au tarif inconnu donne « ? », et le total devient « au moins »', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await call(db, 2, 'photo', 100_000, 0);
      await call(db, 1, 'photo', 3000, 900, 'claude-inconnu');
    },
  });
  await goSettings(page);
  // Sans clé, une dépense passée se lit encore.
  await expect(card(page)).toContainText('au moins 0,20\u00a0$');
  await expect(card(page).getByRole('row', { name: /jeudi 24 décembre \? 1/ })).toHaveCount(1);
  await card(page).getByRole('radio', { name: '7\u00a0j', exact: true }).check();
  await touch(page, 5.5 / 7);
  await expect(card(page).locator('[class*=bubble]')).toContainText('?');
  await card(page).scrollIntoViewIfNeeded();
  await checkScreen(page, 'depense-inconnue');
});

test('I19 sans clé ni dépense, pas de carte ; avec une clé, elle attend, puis compte la première réponse', async ({ page }) => {
  await fakeClaude(page, () => ({ raw: { usage: { input_tokens: 200_000, output_tokens: 0 } } }), { key: null });
  await openApp(page, { now, storage: 'indexeddb' });
  await goSettings(page);
  await expect(page.getByLabel('Clé Claude')).toBeVisible();
  await expect(card(page)).toHaveCount(0);

  await page.evaluate(() => localStorage.setItem('kcal.key', 'sk-ant-essai'));
  await page.reload();
  await goSettings(page);
  await expect(card(page)).toContainText("Rien encore\u00a0: chaque réponse de Claude s'ajoutera ici.");
  await card(page).scrollIntoViewIfNeeded();
  await checkScreen(page, 'depense-vide');

  await page.getByRole('button', { name: 'Vérifier', exact: true }).click();
  await expect(card(page)).toContainText('0,02\u00a0$');
  await expect(card(page)).toContainText('sur 30\u00a0jours, 1\u00a0appel');
  await expect(card(page).getByRole('row', { name: /1 essai de la clé/ })).toHaveCount(1);
});
