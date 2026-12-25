import { writeFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { readState } from '../src/db/state.ts';
import { openNode } from '../src/db/node.ts';
import { openApp } from './app.ts';
import { fakeClaude } from './claude.ts';
import { checkScreen } from './ecran.ts';

const KEY = 'sk-ant-api03-Secret_123';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const field = (page: Page) => page.getByLabel('Clé Claude');
const open = async (page: Page) => {
  await openApp(page, { now: '2026-12-24T12:30', storage: 'indexeddb' });
  await goSettings(page);
};
const goSettings = (page: Page) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name: 'Réglages' }).click();
const kept = (page: Page) => page.evaluate(() => localStorage.getItem('kcal.key'));
const check = async (page: Page, key: string) => {
  await field(page).fill(key);
  await button(page, 'Vérifier').click();
};

test('I1 la clé se tape masquée, se vérifie, reste après un rechargement et se retire', async ({ page }) => {
  const calls = await fakeClaude(page, () => ({ raw: {} }), { key: null });
  await open(page);
  await expect(field(page)).toHaveAttribute('type', 'password');
  await expect(page.getByText("Une photo, même de ton frigo, une phrase, l'adresse ou les étapes d'une recette partent chez Anthropic, qui les garde jusqu'à 30 jours, davantage si un contrôle de sécurité les signale. Elles n'entraînent aucun modèle sans ton accord.")).toBeVisible();
  await expect(page.getByText(/^Quand tu corriges un repas, ou pour reconnaître ses aliments, leurs noms et leurs quantités partent aussi/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Fixer un plafond de dépense' })).toHaveAttribute('href', 'https://platform.claude.com/spending/spend-limits');
  await field(page).scrollIntoViewIfNeeded();
  await checkScreen(page, 'cle-vide');
  await check(page, `  ${KEY}\n`);
  await expect(page.getByText('Clé vérifiée.')).toBeVisible();
  await expect(field(page)).toHaveCount(0);
  expect(calls).toHaveLength(1);
  expect(await kept(page)).toBe(KEY);
  await page.getByLabel('Texte, traduction et lien').scrollIntoViewIfNeeded();
  await expect(page.getByRole('list', { name: 'Ce que fait Claude' }).getByRole('listitem').first(), 'son filet reste dans sa rangée').toHaveCSS('position', 'relative');
  await checkScreen(page, 'cle-verifiee');

  await page.reload();
  await goSettings(page);
  await expect(page.getByText('Clé enregistrée sur cet iPhone.')).toBeVisible();
  await button(page, 'Retirer la clé').click();
  await expect(field(page)).toHaveValue('');
  expect(await kept(page)).toBeNull();
});

test('I1 clé refusée : « Modifier la clé » rouvre le champ, et rien n’est gardé', async ({ page }) => {
  let status = 401;
  const calls = await fakeClaude(page, () => (status === 200 ? { raw: {} } : { fail: { status } }), { key: null });
  await open(page);
  await check(page, 'sk-ant-admin01-abc');
  await expect(page.getByText(/^Clé refusée\. Une clé d'administration/)).toBeVisible();
  expect(calls).toHaveLength(0);
  await button(page, 'Modifier la clé').click();
  await expect(field(page)).toBeFocused();
  await check(page, KEY);
  await expect(page.getByText('Clé refusée.', { exact: true })).toBeVisible();
  expect(await kept(page)).toBeNull();
  await checkScreen(page, 'cle-refusee');
  await button(page, 'Modifier la clé').click();
  status = 200;
  await check(page, KEY);
  await expect(page.getByText('Clé vérifiée.')).toBeVisible();
});

test('I1 crédit épuisé : la clé est bonne, elle est gardée ; panne : elle reste dans le champ', async ({ page }) => {
  let status = 529;
  await fakeClaude(page, () => ({ fail: { status } }), { key: null });
  await open(page);
  await check(page, KEY);
  await expect(page.getByText('Claude ne répond pas pour le moment. Réessaie plus tard.')).toBeVisible();
  await expect(field(page)).toHaveValue(KEY);
  expect(await kept(page)).toBeNull();
  status = 402;
  await button(page, 'Vérifier').click();
  await expect(page.getByText('Crédit épuisé ou plafond atteint.')).toBeVisible();
  expect(await kept(page)).toBe(KEY);
  await checkScreen(page, 'cle-credit');
});

test('I1 une clé gardée puis refusée : « Modifier la clé », l’ancienne reste jusqu’à la nouvelle', async ({ page }) => {
  await fakeClaude(page, () => ({ fail: { status: 401 } }));
  await open(page);
  await button(page, 'Vérifier').click();
  await expect(page.getByText('Clé refusée.', { exact: true })).toBeVisible();
  await button(page, 'Modifier la clé').click();
  await expect(field(page)).toHaveValue('');
  expect(await kept(page)).toBe('sk-ant-essai');
});

test('I1 la clé n’est ni dans la base, ni dans l’export ; I2 les modèles choisis y sont', async ({ page }, info) => {
  await page.addInitScript(() => {
    Object.assign(navigator, { canShare: () => true, share: async ({ files }: { files: File[] }) => void Object.assign(window, { exported: files[0] }) });
  });
  await fakeClaude(page, () => ({ raw: {} }), { key: null });
  await open(page);
  await check(page, KEY);
  await expect(page.getByText('Clé vérifiée.')).toBeVisible();
  await expect(page.getByLabel('Photo, frigo et étiquette')).toHaveValue('claude-sonnet-5-6');
  await expect(page.getByLabel('Texte, traduction et lien')).toHaveValue('claude-haiku-5-5');
  await page.getByLabel('Photo, frigo et étiquette').selectOption('Haiku 5.5');
  await page.getByLabel('Texte, traduction et lien').selectOption('Sonnet 5.6');
  // Quitter l'onglet puis y revenir relit la base.
  await page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name: 'Accueil' }).click();
  await goSettings(page);
  await expect(page.getByLabel('Photo, frigo et étiquette')).toHaveValue('claude-haiku-5-5');
  await button(page, 'Exporter').click();
  await expect(page.getByText("Dernière sauvegarde aujourd'hui.")).toBeVisible();

  const [file, base, places] = await page.evaluate(async () => {
    const bytes = async (blob: Blob) => [...new Uint8Array(await blob.arrayBuffer())];
    const opening = indexedDB.open('kcalculator', 1);
    await new Promise((done) => (opening.onsuccess = done));
    const reading = opening.result.transaction('files').objectStore('files').getAll();
    await new Promise((done) => (reading.onsuccess = done));
    const exported = (window as unknown as { exported: File }).exported;
    const holders = Object.keys(localStorage).filter((name) => localStorage.getItem(name)!.includes('Secret'));
    return [await bytes(exported), await bytes(new Blob(reading.result as BlobPart[])), holders] as const;
  });
  expect(places).toEqual(['kcal.key']);
  for (const bytes of [file, base]) {
    expect(bytes.length).toBeGreaterThan(10_000);
    expect(Buffer.from(bytes).includes('Secret_123')).toBe(false);
  }
  const path = info.outputPath('export.db');
  await writeFile(path, Buffer.from(file));
  const db = openNode(path);
  expect(await readState(db, 'ai.model')).toEqual({ photo: 'claude-haiku-5-5', text: 'claude-sonnet-5-6' });
  await db.close();
});
