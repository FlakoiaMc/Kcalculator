import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import type { StorageKind } from '../src/db/web.ts';
import { addFood, databaseFile, openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

const NOW = '2026-12-24T12:30';
const REFUSED = "Ce fichier n'est pas une sauvegarde KCalculator. Rien n'a changé.";
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const goTo = (page: Page, tab: 'Accueil' | 'Réglages') => page.getByRole('navigation').getByRole('button', { name: tab }).click();

/** Des entrées de 100 kcal, une par jour. */
const entries = (...days: string[]) => async (db: Db) => {
  const { lastId } = await db.run("INSERT INTO food (source, name, kcal) VALUES ('personal', 'Soupe de courge', 100)");
  for (const day of days)
    await addLine(db, await createEntry(db, { day, time: '12:00' }), lastId, { quantity: 100, unit_label: 'g', unit_amount: 1 });
};

async function choose(page: Page, buffer: Buffer, name = 'kcalculator-2026-12-24.db', by = 'Importer') {
  const picking = page.waitForEvent('filechooser');
  await button(page, by).click();
  await (await picking).setFiles({ name, mimeType: 'application/octet-stream', buffer });
}

/** La feuille de partage d'iOS : `outcomes` dit ce que répond chaque appel. Les noms des fichiers reçus restent dans la page. */
async function fakeShare(page: Page, ...outcomes: ('ok' | 'AbortError' | 'NotAllowedError')[]) {
  await page.addInitScript((outcomes) => {
    const shared: string[] = [];
    Object.assign(window, { shared });
    navigator.canShare = () => true;
    navigator.share = async ({ files }: ShareData = {}) => {
      const outcome = outcomes.shift();
      if (outcome !== 'ok') throw new DOMException('non', outcome);
      shared.push(files![0]!.name, new TextDecoder().decode(await files![0]!.slice(0, 15).arrayBuffer()));
    };
  }, outcomes);
}
const shared = (page: Page) => page.evaluate(() => (window as unknown as { shared: string[] }).shared);

for (const storage of ['opfs', 'indexeddb'] satisfies StorageKind[]) {
  test(`D6 D7 exporter, tout changer, importer : tout revient, et survit au rechargement (${storage})`, async ({ page }) => {
    await page.addInitScript(() => (navigator.canShare = () => false));
    await openApp(page, { now: NOW, storage });
    await addFood(page, 'tomate', 'Tomate sans précision, crue (aliment moyen)');
    await button(page, 'Terminé').click();
    const card = page.getByRole('main').getByRole('button', { name: /^Tomate sans précision/ });
    await expect(card).toBeVisible();

    await goTo(page, 'Réglages');
    await expect(page.getByText('Aucune sauvegarde.')).toBeVisible();
    const downloading = page.waitForEvent('download');
    await button(page, 'Exporter').click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('kcalculator-2026-12-24.db');
    await expect(page.getByText("Dernière sauvegarde aujourd'hui.")).toBeVisible();
    const file = await readFile(await download.path());

    await goTo(page, 'Accueil');
    await button(page, 'Plus : Tomate sans précision').click();
    await button(page, 'Supprimer').click();
    await expect(page.getByText('Rien noté.', { exact: true })).toBeVisible();

    await goTo(page, 'Réglages');
    await choose(page, file);
    await expect(page.getByText("1 entrée, le 24 décembre 2026. Cet iPhone n'a aucune entrée.")).toBeVisible();
    await button(page, 'Remplacer').click();
    await expect(page.getByText('1 entrée importée')).toBeVisible();
    await expect(card).toBeVisible();

    await page.reload();
    await expect(card).toBeVisible();
    await goTo(page, 'Réglages');
    await expect(page.getByText("Dernière sauvegarde aujourd'hui.")).toBeVisible();
    // La recherche marche encore, Ciqual comprise.
    await goTo(page, 'Accueil');
    await addFood(page, 'riz blanc cuit', 'Riz blanc, cuit, sans sel ajouté');
  });
}

test('D6 un partage annulé ne compte pas comme un export, un partage fait compte', async ({ page }) => {
  await fakeShare(page, 'AbortError', 'ok');
  await openApp(page, { now: NOW, seed: async (db) => (await entries('2026-12-24')(db), writeState(db, 'export.last', '2026-11-20')) });
  await goTo(page, 'Réglages');
  await expect(page.getByText('Dernière sauvegarde il y a 34 jours.')).toBeVisible();
  await checkScreen(page, 'sauvegarde-ancienne');
  await button(page, 'Exporter').click();
  await expect(button(page, 'Exporter')).toBeEnabled();
  await expect(page.getByText('Dernière sauvegarde il y a 34 jours.')).toBeVisible();
  expect(await shared(page)).toEqual([]);
  await button(page, 'Exporter').click();
  await expect(page.getByText("Dernière sauvegarde aujourd'hui.")).toBeVisible();
  expect(await shared(page)).toEqual(['kcalculator-2026-12-24.db', 'SQLite format 3']);
});

test('D6 iOS refuse le partage : « Partager le fichier » reprend le fichier déjà lu', async ({ page }) => {
  await fakeShare(page, 'NotAllowedError', 'AbortError', 'ok');
  await openApp(page, { now: NOW, storage: 'indexeddb' });
  await goTo(page, 'Réglages');
  await button(page, 'Exporter').click();
  await expect(button(page, 'Partager le fichier')).toBeVisible();
  await expect(page.getByText('Aucune sauvegarde.')).toBeVisible();
  await checkScreen(page, 'sauvegarde-partager');
  await button(page, 'Partager le fichier').click();
  await expect(button(page, 'Partager le fichier')).toBeEnabled();
  await button(page, 'Partager le fichier').click();
  await expect(page.getByText("Dernière sauvegarde aujourd'hui.")).toBeVisible();
  await expect(button(page, 'Exporter')).toBeVisible();
  expect(await shared(page)).toHaveLength(2);
});

test('D7 annuler, puis des fichiers refusés : rien ne change', async ({ page }) => {
  await openApp(page, { now: NOW, seed: entries('2026-12-23', '2026-12-24') });
  await goTo(page, 'Réglages');

  await choose(page, await databaseFile(entries('2026-03-03', '2026-06-01', '2026-12-24')));
  await expect(page.getByText('3 entrées, du 3 mars au 24 décembre 2026. Les 2 entrées de cet iPhone seront remplacées.')).toBeVisible();
  await checkScreen(page, 'sauvegarde-confirmer');
  await button(page, 'Annuler').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await choose(page, Buffer.from('Une photo de vacances'), 'photo.jpg');
  await expect(page.getByText(REFUSED)).toBeVisible();
  await checkScreen(page, 'sauvegarde-refusee');
  const healthy = await databaseFile(entries('2026-12-24'));
  const again = 'Choisir un autre fichier';
  for (const damaged of [healthy.subarray(0, 40_000), Buffer.from(healthy).fill(0xa5, 100, 4096), Buffer.from(healthy).fill(0xa5, 4096)]) {
    await choose(page, damaged, 'kcalculator.db', again);
    await expect(button(page, again)).toBeEnabled();
    await expect(page.getByText(REFUSED)).toBeVisible();
  }
  await choose(page, await databaseFile((db) => db.script('PRAGMA user_version = 99')), 'kcalculator.db', again);
  await expect(page.getByText("Cette sauvegarde vient d'une version plus récente de KCalculator. Rien n'a changé.")).toBeVisible();

  await goTo(page, 'Accueil');
  await expect(page.getByRole('main').getByRole('button', { name: /^Soupe de courge/ })).toBeVisible();
  await goTo(page, 'Réglages');
  await expect(button(page, 'Importer')).toBeVisible();
});

test('D7 un fichier en mode WAL s’importe, et le brouillon qu’il porte ne se rouvre pas', async ({ page }) => {
  await openApp(page, { now: NOW, storage: 'opfs' });
  await goTo(page, 'Réglages');
  const file = await databaseFile(async (db) => {
    await entries('2026-12-24')(db);
    await writeState(db, 'draft.search', { value: 'riz', layers: [{ id: 1, kind: 'sheet', sheet: { name: 'add' } }], day: '2026-12-24', leftOn: '2026-12-24' });
    await db.all('PRAGMA journal_mode = WAL');
  });
  expect(file[18]).toBe(2);
  await choose(page, file);
  await button(page, 'Remplacer').click();
  const card = page.getByRole('main').getByRole('button', { name: /^Soupe de courge/ });
  await expect(card).toBeVisible();
  await page.reload();
  await expect(card).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await addFood(page, 'riz blanc cuit', 'Riz blanc, cuit, sans sel ajouté'); // Ciqual, absente du fichier, est revenue
});
