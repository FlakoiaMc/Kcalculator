import { expect, test, type Page } from '@playwright/test';
import { requestAnalysis } from '../src/db/analysis.ts';
import type { Db } from '../src/db/db.ts';
import { openApp } from './app.ts';
import { fakeClaude, lostNetwork, meal, nothing } from './claude.ts';

/** De la réponse de Claude aux lignes du journal, dans la vraie appli : la file, le rapprochement, les pannes. */

const now = '2026-12-24T12:30';
const seed = async (db: Db) => {
  await requestAnalysis(db, { day: '2026-12-24', time: '12:15', name: 'riz et deux œufs', text: 'riz et deux œufs' });
};
const RICE = { nom: 'riz blanc', etat: 'cuit', grammes: 150 } as const;
const EGGS = { nom: 'œuf', etat: 'cru', quantite: 2, unite: 'piece', grammes: 110, origine: 'donnee' } as const;
const card = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(name) }).first();

test('I12 I4 phrase demandée sur un réseau sans débit, remplie à son retour', async ({ page }) => {
  const calls = await fakeClaude(page, () => meal(RICE, EGGS));
  const networkBack = await lostNetwork(page);
  await openApp(page, { now, seed: async () => undefined });
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill('riz');
  await expect(page.getByRole('button', { name: /^Ajouter Riz/ }).first()).toBeVisible(); // Ciqual est prête
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill('riz et deux œufs');
  await page.getByRole('button', { name: /Détailler avec l'IA/ }).click();
  await expect(page.getByText('En attente du réseau')).toBeVisible();
  expect(calls).toHaveLength(0);
  await networkBack();
  await expect(page.getByText('En attente du réseau')).toBeHidden();
  await expect(page.getByText(/≈/).first()).toBeVisible();
  expect(calls.map(({ usage, text }) => [usage, text])).toEqual([['analyse', 'riz et deux œufs']]);
  await card(page, 'riz et deux œufs').click();
  await expect(page.getByRole('button', { name: /^Oeuf cru, 2 fois œuf sans coquille, 100 grammes/ })).toBeVisible(); // I8 : le poids de la base
});

test('I3 réponse avec calories refusée : ratée, un seul appel, « Reprendre » la relance', async ({ page }) => {
  const good = meal(RICE);
  const calls = await fakeClaude(page, (_, index) => (index ? good : { ...good, lignes: [{ ...good.lignes[0], kcal: 230 }] }));
  await openApp(page, { now, seed });
  await expect(page.getByText('Analyse ratée')).toBeVisible();
  expect(calls).toHaveLength(1);
  await card(page, 'riz et deux œufs').click();
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await expect(page.getByRole('button', { name: /^Riz blanc, cuit/ })).toBeVisible();
  expect(calls).toHaveLength(2);
});

test('I12 aucun_aliment : la carte reste, ratée', async ({ page }) => {
  const calls = await fakeClaude(page, () => nothing('aucun_aliment', 'Je ne vois rien à manger.'));
  await openApp(page, { now, seed });
  await expect(page.getByText('Analyse ratée')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Analyse ratée')).toBeVisible();
  expect(calls).toHaveLength(1);
});

test('I12 panne passagère : elle attend, puis repart seule', async ({ page }) => {
  const calls = await fakeClaude(page, (_, index) =>
    index ? meal(RICE) : { fail: { status: 529, headers: { 'x-should-retry': 'false' } } },
  );
  await openApp(page, { now, seed });
  await expect(page.getByText('Claude ne répond pas, nouvel essai bientôt')).toBeVisible();
  await page.clock.fastForward(61_000);
  await expect(page.getByText(/≈/).first()).toBeVisible();
  expect(calls).toHaveLength(2);
});
