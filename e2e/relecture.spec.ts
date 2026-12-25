import { expect, test, type Page } from '@playwright/test';
import type { LineOrigin, Quantity } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { addFood, createEntry, type NewEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import { openApp, plus } from './app.ts';
import { meal } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** Relire une analyse dans l'entrée (I8, I9, I11, I12, J20, J21). Les états de `analysis` sont plantés en SQL. */
const DAY = '2026-12-24';
const g = (quantity: number): Quantity => ({ quantity, unit_label: 'g', unit_amount: 1 });
type Line = [code: string | null, quantity: Quantity, origin?: LineOrigin, name?: string];
const EGG: Line = ['22000', { quantity: 2, unit_label: 'œuf sans coquille', unit_amount: 50 }, 'given'];
const RICE: Line = ['9104', g(150), 'seen'];
const APPLE: Line = ['13039', g(150), 'assumed'];
const UNKNOWN: Line = [null, g(80), 'seen', 'Beignet de fleur de courgette'];

interface Analysis {
  kind?: 'photo' | 'text' | 'correction';
  state: string;
  text?: string;
  error?: string;
  response?: object;
}

async function openEntry(page: Page, lines: Line[], analysis?: Analysis, entry: Partial<NewEntry> = {}) {
  const seed = async (db: Db) => {
    const entryId = await createEntry(db, { day: DAY, time: '12:30', needs_review: lines.length ? 1 : 0, ...entry });
    for (const [code, q, origin, name] of lines) {
      if (code) {
        const { id } = (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))!;
        await addFood(db, entryId, id, q, origin);
      } else
        await db.run(
          `INSERT INTO entry_line (entry_id, position, name, quantity, unit_label, unit_amount, origin)
           VALUES (?1, (SELECT COUNT(*) FROM entry_line WHERE entry_id = ?1), ?2, ?3, ?4, ?5, ?6)`,
          [entryId, name!, q.quantity, q.unit_label, q.unit_amount, origin!],
        );
    }
    if (analysis) {
      const { kind = 'text', state, text = '', error = null, response } = analysis;
      // Loin dans le futur : la file n'y touche pas pendant l'essai.
      await db.run(
        `INSERT INTO analysis (entry_id, kind, input_text, state, attempts, started_at, next_try_at, error, response)
         VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
        [entryId, kind, text, state, state === 'running' ? `${DAY}T12:05:00Z` : null, state === 'waiting' ? `${DAY}T23:00:00Z` : null, error, response ? JSON.stringify(response) : null],
      );
    }
    const layers = [{ id: 1, kind: 'screen', screen: { name: 'entry', entryId } }];
    await writeState(db, 'draft.decor', { value: 0, layers, day: DAY, leftOn: DAY });
  };
  await openApp(page, { now: `${DAY}T13:05`, seed });
  await expect(page.getByLabel('Nom')).toBeVisible();
}

/** Dans l'entrée seulement : la carte de l'accueil, dessous, dit la même chose. */
const screen = (page: Page) => page.getByRole('region', { name: 'Repas' });
const state = (page: Page, words: string) => screen(page).getByText(words);
const row = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
/** La rangée entière : le nom d'un côté, la quantité de l'autre. */
const line = (page: Page, name: string) => screen(page).getByRole('listitem').filter({ hasText: name });
const total = (page: Page) => page.getByRole('group', { name: 'Total du repas' });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const text = (value: string) => value.replaceAll(' ', '\u00a0');
/** Range une photo sous ce nom, avant que l'appli s'ouvre. */
const withPhoto = (page: Page, name: string) =>
  page.addInitScript(async (name) => {
    if (!location.pathname.endsWith('decor.html')) return;
    const opening = indexedDB.open('kcalculator-photos', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('photos');
    await new Promise((done) => (opening.onsuccess = done));
    const canvas = Object.assign(document.createElement('canvas'), { width: 1344, height: 1008 });
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#7a9a4d';
    pen.fillRect(0, 0, 1344, 1008);
    const bytes = await (await new Promise<Blob>((done) => canvas.toBlob((blob) => done(blob!), 'image/jpeg'))).arrayBuffer();
    opening.result.transaction('photos', 'readwrite').objectStore('photos').put(bytes, name);
    opening.result.close();
  }, name);
const withKey = (page: Page) => page.addInitScript(() => localStorage.setItem('kcal.key', 'sk-ant-essai'));

// ------------------------------------------------------------- En attente

test('I12 en attente : « Claude regarde la photo… », la note, « Saisir à la main », jamais « 0 kcal »', async ({ page }) => {
  await openEntry(page, [], { kind: 'photo', state: 'running', text: 'sans la sauce' }, { name: 'Repas photographié' });
  await expect(state(page, 'Claude regarde la photo…')).toBeVisible();
  await expect(page.getByText('sans la sauce')).toBeVisible();
  await expect(screen(page).getByText(/kcal/)).toHaveCount(0);
  await expect(button(page, 'Reprendre')).toHaveCount(0);
  await button(page, 'Saisir à la main').click();
  await page.getByRole('searchbox').fill('pomme');
  await button(page, 'Ajouter Pomme, chair et peau, crue').click();
  await button(page, 'Terminé').click();
  await expect(row(page, 'Pomme')).toBeVisible();
  await expect(state(page, 'Claude regarde la photo…')).toHaveCount(0);
});

test('I12 sans réseau : « En attente du réseau »', async ({ page, context }) => {
  await openEntry(page, [], { state: 'waiting', text: 'deux œufs' }, { name: 'deux œufs' });
  await context.setOffline(true);
  await expect(state(page, 'En attente du réseau')).toBeVisible();
  await expect(state(page, 'Analyse en cours')).toHaveCount(0);
  await expect(screen(page).getByText(/kcal/)).toHaveCount(0);
});

test('partie 6 analyse ratée : le message de l’IA et ses trois actions ; « Reprendre » relance', async ({ page }) => {
  await withKey(page);
  await page.route('https://api.anthropic.com/**', () => {}); // ne répond jamais
  await openEntry(page, [], { state: 'failed', text: 'une voiture', error: 'Je ne vois aucun aliment.' });
  await expect(page.getByText('Je ne vois aucun aliment.')).toBeVisible();
  await expect(button(page, 'Saisir à la main')).toBeVisible();
  await expect(button(page, 'Supprimer')).toHaveCount(1);
  await button(page, 'Reprendre').click();
  await expect(state(page, 'Analyse en cours')).toBeVisible();
});

test('partie 6 analyse ratée sans message : « L\'analyse n\'a pas abouti. » ; « Supprimer » ramène à l’accueil', async ({ page }) => {
  await openEntry(page, [], { state: 'failed' });
  await expect(page.getByText("L'analyse n'a pas abouti.")).toBeVisible();
  await button(page, 'Supprimer').click();
  await expect(plus(page)).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Entrée supprimée');
});

// --------------------------------------------------------------- À relire

test('I9 « ≈ » jusqu’à « C’est bon » ; les deux lignes les plus caloriques d’abord ; la ligne supposée se signale', async ({ page }) => {
  await openEntry(page, [EGG, RICE, APPLE], { state: 'done' });
  await expect(total(page)).toContainText('≈');
  for (const name of ['Oeuf cru', 'Riz blanc']) await expect(row(page, name)).toContainText("À vérifier d'abord");
  await expect(row(page, 'Pomme')).not.toContainText('À vérifier');
  await expect(row(page, 'Pomme')).toContainText('supposé');
  await expect(row(page, 'Pomme')).toHaveAccessibleName(/supposé$/);
  await button(page, "C'est bon").click();
  await expect(button(page, "C'est bon")).toHaveCount(0);
  await expect(total(page)).not.toContainText('≈');
  await expect(page.getByText(/À vérifier d'abord|supposé/)).toHaveCount(0);
});

test('I8 un poids hors de 1 à 2 000 g porte « poids à confirmer » jusqu’à ce qu’on touche sa quantité', async ({ page }) => {
  await openEntry(page, [EGG, ['9104', g(2400), 'seen']], { state: 'done' });
  await expect(row(page, 'Riz blanc')).toContainText('poids à confirmer');
  await expect(row(page, 'Oeuf cru')).not.toContainText('poids à confirmer');
  await row(page, 'Riz blanc').click();
  await page.getByRole('textbox', { name: 'Quantité' }).fill('240');
  await expect(line(page, 'Riz blanc')).toContainText(text('240 g'));
  await expect(page.getByText('poids à confirmer')).toHaveCount(0);
});

test('I11 une ligne sans aliment garde nom et poids, valeurs « ? » ; chercher la remplit au même poids', async ({ page }) => {
  await openEntry(page, [RICE, UNKNOWN], { state: 'done' });
  await expect(line(page, 'Beignet')).toContainText(text('80 g'));
  await expect(row(page, 'Beignet')).toContainText(text('? kcal'));
  for (const name of ['Chercher', 'Scanner', 'Créer']) await expect(button(page, name)).toHaveCount(1);
  await button(page, 'Chercher').click();
  await page.getByRole('searchbox').fill('pomme');
  await page.getByRole('dialog').getByRole('button', { name: /^Pomme, chair et peau, crue/ }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(line(page, 'Pomme')).toContainText(text('80 g'));
  await expect(button(page, 'Chercher')).toHaveCount(0);
});

test('I11 créer reprend le nom de la ligne, et la fiche créée la remplit', async ({ page }) => {
  await openEntry(page, [RICE, UNKNOWN], { state: 'done' });
  await button(page, 'Créer').click();
  const card = page.getByRole('region', { name: 'Aliment' });
  await expect(card.getByLabel('Nom')).toHaveValue('Beignet de fleur de courgette');
  await card.getByLabel('Calories').fill('250');
  await button(page, 'Enregistrer').click();
  await expect(row(page, 'Beignet')).toContainText(text('200 kcal'));
  await expect(row(page, 'Beignet')).toHaveCount(1);
  await expect(button(page, 'Créer')).toHaveCount(0);
});

test('I14 « Corriger » ouvre la feuille ; une correction prête se signale', async ({ page }) => {
  await withKey(page);
  const response = meal({ nom: 'œuf', ligne: 1, quantite: 1, unite: 'piece', grammes: 50 }, { nom: 'riz blanc', ligne: 2, grammes: 150 });
  await openEntry(page, [EGG, RICE], { kind: 'correction', state: 'answered', text: 'un seul œuf', response });
  await expect(button(page, /^Corriger/)).toContainText('Correction prête');
  await button(page, /^Corriger/).click();
  await expect(page.getByRole('dialog', { name: 'Corriger' })).toBeVisible();
});

// --------------------------------------------------- Calories et macros

const kcal = (page: Page) => page.getByRole('textbox', { name: 'Calories' });

test('J20 J3 toucher les calories les édite : ma part suit, et tous ses aliments', async ({ page }) => {
  await openEntry(page, [EGG, RICE]);
  await button(page, /^Calories/).click();
  await expect(kcal(page)).toBeFocused();
  await kcal(page).fill('600');
  await kcal(page).press('Enter');
  await expect(total(page)).toContainText(text('600 kcal'));
  await expect(page.getByRole('textbox', { name: 'Ma part' })).toHaveValue('403'); // 250 g × 600 ÷ 372,5
  await expect(line(page, 'Riz blanc')).toContainText(text('242 g'));
});

test('J20 le champ ouvert ne déplace pas « C’est bon », qui se touche juste après', async ({ page }) => {
  await openEntry(page, [EGG, ['9104', g(2400), 'seen']], { state: 'done' });
  const before = await button(page, "C'est bon").boundingBox();
  await button(page, /^Calories/).click();
  await expect(kcal(page)).toHaveValue('3\u202f860');
  expect((await button(page, "C'est bon").boundingBox())!.y).toBe(before!.y);
  expect(await kcal(page).evaluate((input) => input.scrollWidth - input.clientWidth)).toBeLessThanOrEqual(1);
});

test('J20 à une seule ligne, sa quantité change', async ({ page }) => {
  await openEntry(page, [['9104', g(100), 'seen']]);
  await button(page, /^Calories/).click();
  await kcal(page).fill('200');
  await kcal(page).press('Enter');
  await expect(line(page, 'Riz blanc')).toContainText(text('129 g'));
  await expect(total(page)).toContainText(text('200 kcal'));
});

test('J20 une valeur inconnue bloque le champ : « Il manque des valeurs. »', async ({ page }) => {
  await openEntry(page, [RICE, UNKNOWN]);
  await expect(total(page)).toContainText('Il manque des valeurs.');
  await expect(button(page, /^Calories/)).toHaveCount(0);
});

test('J21 toucher une macro montre les grammes de chaque ligne ; toucher à nouveau revient aux calories', async ({ page }) => {
  await openEntry(page, [EGG, RICE, UNKNOWN]);
  const carbs = total(page).getByRole('button', { name: /^Glucides/ });
  await carbs.click();
  await expect(carbs).toHaveAttribute('aria-pressed', 'true');
  await expect(row(page, 'Riz blanc')).toHaveAccessibleName(/ \d+ grammes de glucides/);
  await expect(row(page, 'Riz blanc')).not.toContainText('kcal');
  await expect(row(page, 'Beignet')).toContainText(text('? g'));
  await carbs.click();
  await expect(row(page, 'Riz blanc')).toContainText('kcal');
});

test.describe('à voir', () => {
  const PHRASE = 'deux œufs au plat, une assiette de riz et une grande salade de tomates avec de la feta';
  const states: [name: string, ...Parameters<typeof openEntry> extends [Page, ...infer R] ? R : never][] = [
    ['attente', [], { kind: 'photo', state: 'running', text: 'sans la sauce' }, { name: 'Repas photographié' }],
    ['ratee', [], { state: 'failed', text: PHRASE, error: 'Je ne vois aucun aliment sur cette photo.' }, { name: PHRASE }],
    ['remplie', [EGG, ['9104', g(2400), 'seen'], APPLE], { state: 'done' }],
    ['sans-aliment', [UNKNOWN, RICE], { kind: 'correction', state: 'answered' }],
  ];
  for (const [name, ...args] of states)
    test(`partie 6 relecture, ${name}`, async ({ page }) => {
      await openEntry(page, ...args);
      await expect(button(page, 'Supprimer')).toBeAttached();
      await checkScreen(page, `relecture-${name}`);
    });
  test('I12 en attente, la photo envoyée se revoit', async ({ page }) => {
    await withPhoto(page, 'a.jpg');
    await openEntry(page, [], { kind: 'photo', state: 'running', text: 'sans la sauce' }, { name: 'Repas photographié', photo_file: 'a.jpg' });
    await expect(screen(page).locator('img').last()).toBeVisible();
    await checkScreen(page, 'relecture-photo');
  });
  test('partie 6 relecture, édition et macro', async ({ page }) => {
    await openEntry(page, [EGG, RICE, APPLE], { state: 'done' }, { portions: 1.5 });
    await total(page).getByRole('button', { name: /^Lipides/ }).click();
    await button(page, /^Calories/).click();
    await checkScreen(page, 'relecture-edition');
  });
});
