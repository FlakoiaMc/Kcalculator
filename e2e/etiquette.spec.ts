import { expect, test, type Page } from '@playwright/test';
import type { AiLabel } from '../src/core/ai.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import { openApp, plus } from './app.ts';
import { fakeClaude } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** Lire une étiquette, l'accepter, l'ajouter (I15). */
const DAY = '2026-12-24';
const now = `${DAY}T12:30`;
const CODE = '30000001';
const LABEL: AiLabel = {
  ...{ statut: 'ok', nom: 'Barre céréales', marque: '', base: '100g', kcal: 250, kj: 1046 },
  ...{ proteines: 10, glucides: 30, lipides: 10, sucres: 12, fibres: null, sel: 0.5 },
};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** Par rôle : la feuille qui s'en va n'en a plus. */
const field = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const value = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const line = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });

async function shoot(page: Page, name: string) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [800, 600];
    canvas.getContext('2d')!.fillRect(100, 100, 300, 300);
    return canvas.toDataURL('image/jpeg').split(',')[1]!;
  });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()]);
  await chooser.setFiles({ name: 'etiquette.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
}
/** L'écran ouvert sur un produit scanné, comme après une interruption (D4). */
const scanned = async (db: Db, target: { entryId?: number; replaceLineId?: number } = {}) =>
  writeState(db, 'draft.decor', {
    ...{ value: 0, day: DAY, leftOn: DAY },
    layers: [
      { id: 1, kind: 'sheet', sheet: { name: 'add', ...target } },
      { id: 2, kind: 'screen', screen: { name: 'label', barcode: CODE, ...target } },
    ],
  });

test('I15 une étiquette en cinq gestes : lue, acceptée, ajoutée', async ({ page }) => {
  const calls = await fakeClaude(page, () => LABEL);
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await shoot(page, 'Étiquette');
  await expect(value(page, 'Nom')).toHaveValue('Barre céréales');
  await expect(value(page, 'Calories')).toHaveValue('250');
  await expect(value(page, 'Sel')).toHaveValue('0,5');
  await expect(value(page, 'Fibres')).toHaveValue('');
  await checkScreen(page, 'etiquette-lue');
  await button(page, 'Ajouter').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await line(page, 'Barre céréales').click();
  await expect(line(page, 'Barre céréales')).toHaveAccessibleName(/ 250 kilocalories$/);
  expect(calls.map(({ usage }) => usage)).toEqual(['etiquette']);
});

test('I15 des kilojoules pris pour des calories se corrigent avant d’accepter', async ({ page }) => {
  await fakeClaude(page, () => ({ ...LABEL, kcal: 1046, kj: 250 }));
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await shoot(page, 'Étiquette');
  await expect(page.getByText(/ce sont sans doute des kilojoules/)).toBeVisible();
  await checkScreen(page, 'etiquette-kilojoules');
  await button(page, 'Corriger').click();
  await expect(value(page, 'Calories')).toHaveValue('250');
  await expect(page.getByText('valeurs douteuses')).toBeHidden();
});

test('I15 un produit connu est corrigé, pas doublé', async ({ page }) => {
  await fakeClaude(page, () => LABEL);
  const values = { kcal: 400, protein: 1, carbs: 1, fat: 1, fiber: 7, sugars: null, salt: null };
  const seed = async (db: Db) => {
    await createFood(db, { name: 'Ma barre', basis: 'g', ...values, unit: null, barcode: CODE });
    await scanned(db);
  };
  await openApp(page, { now, seed });
  await expect(button(page, "Prendre l'étiquette en photo")).toBeVisible();
  await checkScreen(page, 'etiquette-photo');
  await shoot(page, "Prendre l'étiquette en photo");
  await expect(value(page, 'Calories')).toHaveValue('250');
  await expect(value(page, 'Nom')).toHaveValue('Ma barre');
  await expect(value(page, 'Fibres')).toHaveValue('7');
  await button(page, 'Ajouter').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await plus(page).click();
  await field(page).fill('barre');
  await expect(button(page, 'Ajouter Ma barre')).toHaveCount(1);
  await expect(page.getByRole('dialog').getByText(/250.kcal pour 100.g/)).toBeVisible();
});

test('I15 un produit d’Open Food Facts se corrige et prend la place d’une ligne', async ({ page }) => {
  await fakeClaude(page, () => ({ ...LABEL, base: '100ml' }));
  const seed = async (db: Db) => {
    const sql = "INSERT INTO food (source, source_code, name, brand, kcal, fiber, parts_at) VALUES ('off', ?, 'Boisson', 'Marque test', 400, 7, '2026-12-20T12:00:00Z')";
    const { lastId } = await db.run(sql, [CODE]);
    const entryId = await createEntry(db, { day: DAY, time: '12:30' });
    const lineId = await addFood(db, entryId, lastId, { quantity: 200, unit_label: 'g', unit_amount: 1 });
    await scanned(db, { entryId, replaceLineId: lineId });
  };
  await openApp(page, { now, seed });
  await shoot(page, "Prendre l'étiquette en photo");
  await expect(page.getByText(/^L'étiquette compte pour 100.ml, la fiche pour 100.g/)).toBeVisible();
  await expect(value(page, 'Nom')).toHaveCount(0);
  await value(page, 'Fibres').fill('');
  await value(page, 'Fibres').blur();
  await expect(value(page, 'Fibres')).toHaveValue('7');
  await button(page, 'Enregistrer').click();
  await expect(line(page, 'Boisson')).toHaveCount(1);
  await expect(line(page, 'Boisson')).toHaveAccessibleName(/ 500 kilocalories$/);
});

test('I15 sans réseau, la saisie à la main garde le code du produit', async ({ page }) => {
  const calls = await fakeClaude(page, () => LABEL);
  await openApp(page, { now, seed: (db) => scanned(db) });
  await expect(button(page, "Prendre l'étiquette en photo")).toBeVisible();
  await page.context().setOffline(true);
  await shoot(page, "Prendre l'étiquette en photo");
  await expect(page.getByText(/^Pas de réseau/)).toBeVisible();
  await expect(value(page, 'Calories')).toHaveValue('');
  await checkScreen(page, 'etiquette-sans-reseau');
  await expect(button(page, 'Ajouter')).toBeDisabled();
  await value(page, 'Nom').fill('Biscuit');
  await value(page, 'Calories').fill('480');
  await button(page, 'Ajouter').click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await line(page, 'Biscuit').click();
  await expect(line(page, 'Biscuit')).toHaveAccessibleName(/ 480 kilocalories$/);
  expect(calls).toEqual([]);
});

test('I15 « Annuler » pendant la lecture revient à la feuille ; illisible, la photo se reprend', async ({ page }) => {
  let answer: (label: object) => void = () => {};
  await fakeClaude(page, (_, index) =>
    index ? { ...LABEL, statut: 'illisible', kcal: null } : new Promise<object>((resolve) => (answer = resolve)),
  );
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await shoot(page, 'Étiquette');
  await expect(page.getByText("Lecture de l'étiquette…")).toBeVisible();
  await checkScreen(page, 'etiquette-lecture');
  await button(page, 'Annuler').click();
  await expect(field(page)).toBeVisible();
  answer(LABEL);
  await shoot(page, 'Étiquette');
  await expect(page.getByText(/^Le tableau ne se lit pas/)).toBeVisible();
  await expect(button(page, 'Reprendre la photo')).toBeVisible();
  await checkScreen(page, 'etiquette-illisible');
});

test('I15 sans clé, la saisie à la main dit pourquoi et mène à « Ajouter une clé »', async ({ page }) => {
  const calls = await fakeClaude(page, () => LABEL, { key: null });
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await button(page, 'Étiquette').click();
  await expect(page.getByText("Sans clé Claude, l'étiquette se recopie à la main.")).toBeVisible();
  await checkScreen(page, 'etiquette-sans-cle');
  await value(page, 'Nom').fill('Biscuit');
  await value(page, 'Calories').fill('480');
  await expect(button(page, 'Ajouter')).toBeEnabled();
  await button(page, 'Ajouter une clé').click();
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  expect(calls).toEqual([]);
});
