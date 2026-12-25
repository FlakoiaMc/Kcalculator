import { writeFile } from 'node:fs/promises';
import { expect, test, type Page, type Request } from '@playwright/test';
import { CONTRACT_VERSION } from '../src/ai/contract.ts';
import type { Db } from '../src/db/db.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { openNode } from '../src/db/node.ts';
import { addFood, databaseFile, openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';
import { fakeClaude, meal, nothing } from './claude.ts';

/** Recette : règles intangibles (partie 3) et confidentialité (partie 16). */
const now = '2026-12-24T12:30';
const KEY = 'sk-ant-essai';
const EVIL = '<img src=x onerror="window.pirate=1"><script>window.pirate=1</script>';
/** L'image d'un aliment ou d'un emballage (A19). */
const PICTURE = /^https:\/\/(www\.themealdb\.com|images\.openfoodfacts\.org)\/images\//;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const field = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const main = (page: Page) => page.getByRole('main');
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name }).click();
const cors = { 'access-control-allow-origin': '*' };
const pirated = (page: Page) =>
  page.evaluate(() => [(window as unknown as { pirate?: number }).pirate ?? 0, document.querySelectorAll('#root script, #root img[src="x"], #root [onerror]').length]);

async function detail(page: Page, text: string) {
  await plus(page).click();
  await field(page).fill(text);
  await button(page, 'Détailler avec Claude').click();
}
const HIT = '3017620422003';
async function off(page: Page, name: string) {
  await page.route('https://search.openfoodfacts.org/**', (route) =>
    route.fulfill({ headers: cors, json: { hits: [{ code: HIT, product_name: name, brands: [name], quantity: name }] } }));
  await page.route('https://world.openfoodfacts.org/**', (route) => {
    const n = (value: number, unit = 'g') => ({ value, unit });
    const nutrients = { 'energy-kcal': n(57, 'kcal'), proteins: n(10), carbohydrates: n(4), fat: n(0.1) };
    return route.fulfill({
      headers: cors,
      json: { status: 'success', product: { product_name_fr: name, brands: name, serving_size: name, nutrition: { aggregated_set: { per: '100g', preparation: 'as_sold', nutrients } } } },
    });
  });
}
/** Capte le fichier exporté. */
const catchExport = (page: Page) =>
  page.addInitScript(() => {
    Object.assign(navigator, { canShare: () => true, share: async ({ files }: { files: File[] }) => void Object.assign(window, { exported: files[0] }) });
  });
async function exported(page: Page): Promise<Buffer> {
  await tab(page, 'Réglages');
  await button(page, 'Exporter').click();
  await expect(page.getByText("Dernière sauvegarde aujourd'hui.")).toBeVisible();
  return Buffer.from(await page.evaluate(async () => [...new Uint8Array(await (window as unknown as { exported: File }).exported.arrayBuffer())]));
}

test('règle 9 tout ce qui sort : un nom cherché, un code, une phrase ; la clé ne va que chez Anthropic', async ({ page, context }) => {
  const [sent, pictures]: [Request[], Request[]] = [[], []];
  context.on('request', (request) => {
    if (new URL(request.url()).hostname === 'localhost' || !request.url().startsWith('http')) return;
    (PICTURE.test(request.url()) ? pictures : sent).push(request);
  });
  await fakeClaude(page, ({ usage }) => (usage === 'choix' ? { choix: [{ ligne: 1, candidat: 1 }] } : meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 })));
  await off(page, 'Skyr nature');
  await openApp(page, {
    now,
    seed: async (db: Db) => void (await createEntry(db, { day: '2026-12-23', time: '20:00', name: 'Repas SECRET' })),
  });
  await addFood(page, 'tomate', 'Tomate sans précision, crue (aliment moyen)');
  await button(page, 'Terminé').click();
  expect(sent, 'noter ne sort rien').toHaveLength(0);
  await plus(page).click();
  await field(page).fill('skyr nature');
  await page.waitForTimeout(500);
  expect(sent, 'taper ne sort rien').toHaveLength(0);
  await button(page, 'Produits en ligne').click();
  await button(page, 'Ajouter Skyr nature').click();
  await expect(button(page, /^1 aliment ·/)).toBeVisible();
  await button(page, 'Terminé').click();
  await detail(page, 'riz du midi');
  await expect(main(page).getByRole('button', { name: /^riz du midi/i })).toContainText(/kcal/);

  const seen: string[] = [];
  for (const request of sent) {
    const url = new URL(request.url());
    const headers = await request.allHeaders();
    const all = `${request.url()} ${request.postData() ?? ''}`;
    expect(all).not.toContain(KEY);
    expect(all).not.toContain('SECRET');
    expect(all).not.toContain('Tomate');
    if (url.hostname !== 'api.anthropic.com') expect(JSON.stringify(headers)).not.toContain(KEY);
    else expect(Object.keys(request.postDataJSON() as object).sort()).toEqual(['max_tokens', 'messages', 'model', 'output_config', 'system']);
    expect(headers.cookie).toBeUndefined();
    seen.push(`${request.method()} ${url.hostname}${url.pathname} ${[...url.searchParams.keys()]} ${request.method() === 'POST' ? JSON.stringify((request.postDataJSON() as { messages: unknown }).messages) : url.searchParams.get('q')}`);
  }
  test.info().annotations.push({ type: 'sortie', description: seen.join('\n') });
  expect(new Set(sent.map((request) => new URL(request.url()).hostname))).toEqual(
    new Set(['search.openfoodfacts.org', 'world.openfoodfacts.org', 'api.anthropic.com']),
  );
  // Montrer un aliment demande son image : elle dit quel aliment s'affiche, et rien d'autre.
  expect(pictures.length).toBeGreaterThan(0);
  for (const request of pictures) {
    const { cookie, referer } = await request.allHeaders();
    expect([request.method(), new URL(request.url()).search, request.postData(), cookie, referer]).toEqual(['GET', '', null, undefined, undefined]);
  }
});

test('partie 16 un nom d’Open Food Facts qui porte du HTML s’affiche en texte', async ({ page }) => {
  await off(page, EVIL);
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await field(page).fill('skyr');
  await button(page, 'Produits en ligne').click();
  await expect(page.getByText(EVIL).first()).toBeVisible();
  await page.getByRole('button', { name: `Ajouter ${EVIL}` }).click();
  await expect(button(page, /^1 aliment ·/)).toBeVisible();
  await button(page, 'Terminé').click();
  await main(page).getByRole('button').filter({ hasText: 'onerror' }).first().click();
  await expect(page.getByText(/onerror/).first()).toBeVisible();
  expect(await pirated(page)).toEqual([0, 0]);
});

test('partie 16 ce qu’écrit l’IA, message et noms, s’affiche en texte', async ({ page }) => {
  let failing = true;
  await fakeClaude(page, ({ usage }) => (usage === 'choix' ? { choix: [{ ligne: 1, candidat: 0 }] } : failing ? nothing('aucun_aliment', EVIL) : { ...meal({ nom: EVIL, etat: 'cuit', grammes: 150 }), nom_entree: EVIL }));
  await openApp(page, { now, seed: async () => {} });
  await detail(page, 'un cendrier');
  await main(page).getByRole('button', { name: /^un cendrier/ }).click();
  await expect(page.getByText(EVIL)).toBeVisible();
  expect(await pirated(page)).toEqual([0, 0]);
  failing = false;
  await button(page, 'Reprendre').click();
  await expect(page.getByText(/onerror/).first()).toBeVisible();
  await expect(page.getByText('Il manque des valeurs.')).toBeVisible(); // règle 3 : sans aliment, « ? »
  expect(await pirated(page)).toEqual([0, 0]);
});

test('partie 16 un fichier importé, noms et réglages piégés, s’affiche en texte', async ({ page }) => {
  await openApp(page, { now, storage: 'indexeddb' });
  await tab(page, 'Réglages');
  const file = await databaseFile(async (db) => {
    const { lastId } = await db.run("INSERT INTO food (source, name, kcal) VALUES ('personal', ?, 100)", [EVIL]);
    const entry = await createEntry(db, { day: '2026-12-24', time: '12:00', name: EVIL });
    await addLine(db, entry, lastId, { quantity: 100, unit_label: 'g', unit_amount: 1 });
    await db.run("INSERT INTO app_state (key, value) VALUES ('ai.model', ?)", [JSON.stringify({ photo: EVIL, text: '__proto__' })]);
  });
  const picking = page.waitForEvent('filechooser');
  await button(page, 'Importer').click();
  await (await picking).setFiles({ name: 'kcalculator-2026-12-24.db', mimeType: 'application/octet-stream', buffer: file });
  await button(page, 'Remplacer').click();
  await expect(main(page).getByText(EVIL).first()).toBeVisible();
  await tab(page, 'Réglages');
  await expect(page.getByLabel('Texte, traduction et lien')).toHaveValue('claude-haiku-5-5');
  expect(await pirated(page)).toEqual([0, 0]);
});

test('D6 un repas supprimé ne part pas dans la sauvegarde', async ({ page }) => {
  await catchExport(page);
  await openApp(page, {
    now,
    seed: async (db: Db) => {
      const { lastId } = await db.run("INSERT INTO food (source, name, kcal) VALUES ('personal', 'Soupe', 100)");
      const entry = await createEntry(db, { day: '2026-12-24', time: '12:00', name: 'REPASEFFACE' });
      await addLine(db, entry, lastId, { quantity: 100, unit_label: 'g', unit_amount: 1 });
    },
  });
  await button(page, /^Plus : REPASEFFACE/).click();
  await button(page, 'Supprimer').click();
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
  const bytes = await exported(page);
  expect(bytes.length).toBeGreaterThan(10_000);
  expect(bytes.includes('REPASEFFACE'), 'le nom du repas supprimé se lit encore dans le fichier').toBe(false);
});

test('I13 la version gardée avec la réponse est celle du contrat envoyé', async ({ page }, info) => {
  await catchExport(page);
  await fakeClaude(page, ({ usage }) => (usage === 'choix' ? { choix: [{ ligne: 1, candidat: 1 }] } : meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 })));
  await openApp(page, { now, seed: async () => {} });
  await detail(page, 'riz du midi');
  await expect(main(page).getByRole('button', { name: /^riz du midi/i })).toContainText(/kcal/);
  const path = info.outputPath('export.db');
  await writeFile(path, await exported(page));
  const db = openNode(path);
  const row = await db.get<{ contract_version: number }>('SELECT contract_version FROM analysis');
  await db.close();
  expect(row!.contract_version).toBe(CONTRACT_VERSION);
});

test('règle 1 des calories écrites par l’IA dans le nom du repas ne s’affichent pas', async ({ page }) => {
  await fakeClaude(page, ({ usage }) =>
    usage === 'choix' ? { choix: [{ ligne: 1, candidat: 1 }] } : { ...meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }), nom_entree: 'Bol de riz, 900 kcal' });
  await openApp(page, { now, seed: async () => {} });
  const picture = Buffer.from(await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(300, 200);
    canvas.getContext('2d')!.fillRect(0, 0, 300, 200);
    return [...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg' })).arrayBuffer())];
  }));
  await plus(page).click();
  const picker = page.waitForEvent('filechooser');
  await button(page, 'Photo du plat').click();
  await (await picker).setFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: picture });
  await expect(main(page).getByRole('button', { name: /^Riz blanc/ })).toBeVisible(); // le nom de ses lignes (J8)
  await expect(main(page)).not.toContainText(/Bol de riz|900\skcal/);
});

test('D8 Sources cite les repères et ouvre les licences des bibliothèques, sans quitter l’appli', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await tab(page, 'Réglages');
  await button(page, /^Sources/).click();
  await expect(page.getByText(/Anses, 2016/)).toBeVisible();
  await expect(page.getByText(/\(OMS\)/)).toBeVisible();
  await expect(page.getByText(/Apache 2\.0/)).toBeVisible();
  await expect(page.getByText(/Manrope.*OFL/)).toBeVisible();
  await checkScreen(page, 'sources');
  await page.getByRole('link', { name: 'Licences des bibliothèques' }).click();
  for (const name of ['react', 'react-dom', 'zod', 'zustand', 'zxing-wasm', 'workbox-window', '@sqlite.org/sqlite-wasm']) await expect(page.getByText(`== ${name} `)).toBeVisible();
  await expect(page.getByText('== Manrope ==')).toBeVisible();
});
