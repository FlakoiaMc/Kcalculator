import { expect, test, type Page } from '@playwright/test';
import { AI_USE } from '../src/ai/options.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** « Décrire » : par l'appli (A16) ou par Claude (I17). */
const now = '2026-12-24T12:30';
const seed = async () => {};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const phrase = (page: Page) => page.getByRole('textbox', { name: 'Décris ton repas' });
const improve = (page: Page) => page.getByRole('switch', { name: 'Améliorer avec Claude' });
const row = (page: Page, name: RegExp) => page.getByRole('listitem').getByRole('button', { name });

async function describe(page: Page) {
  await button(page, 'Ajouter').click();
  await button(page, 'Décrire').click();
  await expect(phrase(page)).toBeFocused();
}

test('A16 sans clé, la phrase devient une entrée à relire, et rien ne part', async ({ page }) => {
  const calls = await fakeClaude(page, () => meal(), { key: null });
  await openApp(page, { now, seed });
  await describe(page);
  await expect(phrase(page)).toHaveAttribute('placeholder', '2 œufs, 150 g de riz et une tomate');
  await expect(page.getByText('Écris, ou dicte avec le micro du clavier.')).toBeVisible();
  await expect(page.getByText("Sans clé Claude, l'appli lit la phrase elle-même.")).toBeVisible();
  await expect(improve(page)).toBeDisabled();
  await expect(improve(page)).not.toBeChecked();
  await expect(button(page, 'Lire la phrase')).toBeDisabled();
  await checkScreen(page, 'decrire-sans-cle');
  await phrase(page).fill('deux œufs cent cinquante grammes de riz blanc et une tomate');
  await button(page, 'Lire la phrase').dblclick();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(button(page, "C'est bon")).toBeVisible();
  for (const name of [/^Oeuf cru/, /^Riz blanc/, /^Tomate/]) await expect(row(page, name)).toHaveCount(1);
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveAttribute('placeholder', 'Oeuf cru, riz blanc, tomate sans précision');
  await checkScreen(page, 'decrire-relire');
  await button(page, 'Retour').click();
  await expect(page.getByRole('button', { name: /^Oeuf cru, riz blanc, tomate/ })).toHaveCount(1);
  expect(calls).toEqual([]);
});

test('A16 I11 un aliment introuvable reste une ligne à compléter', async ({ page }) => {
  await openApp(page, { now, seed });
  await describe(page);
  await phrase(page).fill('une banane et 100 g de xyzzy');
  await button(page, 'Lire la phrase').click();
  await expect(row(page, /^Xyzzy/)).toHaveCount(1);
  await row(page, /^Xyzzy/).click();
  await expect(button(page, 'Chercher')).toBeVisible();
  await checkScreen(page, 'decrire-introuvable');
});

test('A16 une phrase sans aliment le dit et reste dans son champ', async ({ page }) => {
  await openApp(page, { now, seed });
  await describe(page);
  await phrase(page).fill('deux');
  await button(page, 'Lire la phrase').click();
  await expect(page.getByText('Aucun aliment dans cette phrase.')).toBeVisible();
  await expect(phrase(page)).toHaveValue('deux');
  await button(page, 'Revenir à la recherche').click();
  await expect(page.getByLabel('Chercher un aliment')).toBeFocused();
});

test('I17 allumé, Claude lit la phrase ; éteint, l’appli, et le choix se garde', async ({ page }) => {
  const calls = await fakeClaude(page, () => new Promise(() => {}));
  await openApp(page, { now, seed });
  await describe(page);
  await expect(improve(page)).toBeChecked();
  await checkScreen(page, 'decrire-claude');
  await phrase(page).fill('blanquette de veau');
  await button(page, 'Détailler avec Claude').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect.poll(() => calls.length).toBe(1);
  await describe(page);
  await improve(page).click();
  await expect(improve(page)).not.toBeChecked();
  await expect(page.getByText(/Rien ne part/)).toBeVisible();
  await phrase(page).fill('une banane');
  await button(page, 'Lire la phrase').click();
  await expect(row(page, /^Banane/)).toHaveCount(1);
  await page.reload();
  await describe(page);
  await expect(improve(page)).not.toBeChecked();
  expect(calls).toHaveLength(1);
});

test('I17 sans réseau, la phrase se lit sur l’iPhone et rien n’attend', async ({ page }) => {
  const calls = await fakeClaude(page, () => meal());
  await openApp(page, { now, seed });
  await describe(page);
  await page.context().setOffline(true);
  await expect(page.getByText("Sans réseau, l'appli lit la phrase elle-même.")).toBeVisible();
  await expect(improve(page)).toBeDisabled();
  await phrase(page).fill('un verre de lait');
  await button(page, 'Lire la phrase').click();
  await expect(row(page, /^Lait/)).toHaveCount(1);
  await page.context().setOffline(false);
  await page.waitForTimeout(500);
  expect(calls).toEqual([]);
});

test('I17 dans les résultats, « Lire la phrase » remplace « Détailler avec l’IA » quand l’option est éteinte', async ({ page }) => {
  await fakeClaude(page, () => meal());
  await openApp(page, { now, seed: (db) => writeState(db, AI_USE, { text: false }) });
  await button(page, 'Ajouter').click();
  await page.getByLabel('Chercher un aliment').fill('riz et tomate');
  await expect(button(page, "Détailler avec l'IA")).toHaveCount(0);
  await button(page, 'Lire la phrase').click();
  for (const name of [/^Riz/, /^Tomate/]) await expect(row(page, name)).toHaveCount(1);
});
