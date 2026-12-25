import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { openApp } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** Corriger une entrée d'une phrase (I14) ; ce que l'IA proposait d'autre (I10). */
const now = '2026-12-24T18:40';
const PHRASE = 'le riz faisait 200 g, sans tomate, avec une cuillère d’huile';

/** Riz et tomate vus par l'IA, œuf saisi à la main. */
async function lunch(db: Db) {
  const id = await createEntry(db, { day: '2026-12-24', time: '12:30', name: 'Déjeuner au bureau' });
  for (const [code, quantity, origin] of [['9104', 150, 'seen'], ['20385', 120, 'seen'], ['22000', 100, 'user']] as const) {
    const food = await db.get<{ id: number }>('SELECT id FROM food WHERE source_code = ?', [code]);
    await addFood(db, id, food!.id, { quantity, unit_label: 'g', unit_amount: 1 }, origin);
  }
  return id;
}

const ANSWER = meal(
  { ligne: 1, nom: 'riz blanc', termes: ['riz blanc cuit'], etat: 'cuit', grammes: 200, origine: 'donnee' },
  { ligne: 3, nom: 'œuf', termes: ['oeuf cru'], etat: 'cru', grammes: 60, origine: 'donnee' },
  { ligne: 0, nom: "huile d'olive", termes: ["huile d'olive"], quantite: 1, unite: 'cuillere_a_soupe', grammes: 10, origine: 'donnee' },
);

const correction = (db: Db, entryId: number, state: string, extra: { response?: object; error?: string } = {}) =>
  db.run('INSERT INTO analysis (entry_id, kind, input_text, state, response, error) VALUES (?, ?, ?, ?, ?, ?)', [
    ...[entryId, 'correction', PHRASE, state],
    extra.response ? JSON.stringify(extra.response) : null,
    extra.error ?? null,
  ]);

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Corriger' });
/** Ouvre l'entrée, puis la feuille. */
async function open(page: Page) {
  await page.getByRole('button', { name: /^Déjeuner au bureau/ }).click();
  await page.getByRole('button', { name: /^Corriger/ }).click();
  await expect(sheet(page)).toBeVisible();
}

test('I14 la phrase part, l’attente se ferme, et les différences attendent un accord', async ({ page }) => {
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  const calls = await fakeClaude(page, async ({ usage }) => {
    if (usage !== 'analyse') return { choix: [] };
    await asked;
    return ANSWER;
  });
  await openApp(page, {
    now,
    seed: async (db) => {
      await db.run("INSERT INTO analysis (entry_id, kind, state) VALUES (?, 'text', 'done')", [await lunch(db)]);
    },
  });
  await open(page);
  await expect(button(page, 'Envoyer')).toBeDisabled();
  await page.getByRole('textbox', { name: 'Ce qui change' }).fill(PHRASE);
  await checkScreen(page, 'correction-phrase');
  await button(page, 'Envoyer').click();
  await expect(sheet(page).getByRole('status')).toHaveText('Analyse en cours');
  await checkScreen(page, 'correction-attente');
  await sheet(page).getByRole('button', { name: 'Fermer' }).last().click();
  await expect(sheet(page)).toBeHidden();
  answer();
  await page.getByRole('button', { name: /^Corriger.*Correction prête/ }).click();
  await expect(sheet(page).getByRole('checkbox')).toHaveCount(4);
  expect(calls[0]!.text).toContain(PHRASE);
});

test('I14 avant et après en clair ; ce qui touche une ligne saisie à la main est décoché ; rien ne change avant « Appliquer »', async ({ page }) => {
  await fakeClaude(page, () => ({ choix: [] }));
  await openApp(page, { now, seed: async (db) => void (await correction(db, await lunch(db), 'answered', { response: ANSWER })) });
  await open(page);
  const row = (name: RegExp) => sheet(page).getByRole('checkbox', { name });
  await expect(row(/^Changée.*Avant : Riz blanc.*150\sg.*Après : Riz blanc.*200\sg$/)).toBeChecked();
  await expect(row(/^Changée.*saisie à la main.*Après : Oeuf.*60\sg$/)).not.toBeChecked();
  await expect(row(/^Retirée.*Tomate/)).toBeChecked();
  await expect(row(/^Ajoutée.*Huile d'olive, 1\s×\scuillère à soupe · 10\sg$/)).toBeChecked();
  await checkScreen(page, 'correction-differences');
  await row(/^Retirée/).click();
  await expect(row(/^Retirée/)).not.toBeChecked();
  await page.keyboard.press('Escape');
  const lines = page.getByRole('button', { name: /^(Riz|Tomate|Oeuf|Huile).*kilocalories/ });
  await expect(lines).toHaveCount(3);
  await expect(lines.first()).toHaveAccessibleName(/150 grammes/);
  await page.getByRole('button', { name: /^Corriger.*Correction prête/ }).click();
  await row(/^Retirée/).click();
  await button(page, 'Appliquer').click();
  await expect(sheet(page)).toBeHidden();
  await expect(lines).toHaveCount(4);
  await expect(lines.first()).toHaveAccessibleName(/200 grammes/);
});

test('I14 « Ne rien changer » clôt la correction et laisse l’entrée telle quelle', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await correction(db, await lunch(db), 'answered', { response: ANSWER })) });
  await open(page);
  await button(page, 'Ne rien changer').click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByText('Correction prête')).toBeHidden();
  await expect(page.getByRole('button', { name: /^Riz.*150 grammes/ })).toBeVisible();
});

test('D4 I14 une phrase refusée, en cours de réécriture, se retrouve ; quittée exprès, elle ne rouvre rien', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await correction(db, await lunch(db), 'failed', { error: 'Pas compris.' })) });
  await open(page);
  await button(page, 'Changer la phrase').click();
  await sheet(page).getByRole('textbox').fill('Le riz faisait 180 g');
  await page.waitForTimeout(400); // la frappe s'écrit
  await page.reload();
  await expect(sheet(page).getByRole('textbox')).toHaveValue('Le riz faisait 180 g');
  await button(page, 'Fermer').click();
  await expect(sheet(page)).toBeHidden();
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole('navigation')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(button(page, 'Retour')).toHaveCount(0);
});

test('I14 une correction ratée dit pourquoi et se reprend', async ({ page }) => {
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'analyse' ? ANSWER : { choix: [] }));
  const error = "Je n'ai pas compris ce qui change.";
  await openApp(page, { now, seed: async (db) => void (await correction(db, await lunch(db), 'failed', { error })) });
  await open(page);
  await expect(sheet(page).getByRole('status')).toHaveText(error);
  await checkScreen(page, 'correction-ratee');
  await button(page, 'Changer la phrase').click();
  await expect(page.getByRole('textbox', { name: 'Ce qui change' })).toHaveValue(PHRASE);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toBeHidden();
  await page.getByRole('button', { name: /^Corriger/ }).click();
  await button(page, 'Reprendre').click();
  await expect(sheet(page).getByRole('checkbox').first()).toBeVisible();
  expect(calls).toHaveLength(1);
});

test('I10 « Changer l’aliment » propose d’abord ce que l’IA hésitait à nommer', async ({ page }) => {
  const response = meal({ nom: 'riz blanc', alternatives: ['riz complet', 'boulgour'] }, { nom: 'tomate' }, { nom: 'œuf' });
  await openApp(page, {
    now,
    seed: async (db) => {
      const id = await lunch(db);
      await db.run("INSERT INTO analysis (entry_id, kind, state, response) VALUES (?, 'text', 'done', ?)", [id, JSON.stringify(response)]);
    },
  });
  await page.getByRole('button', { name: /^Déjeuner au bureau/ }).click();
  await page.getByRole('button', { name: /^Plus : Riz/ }).click();
  await button(page, "Changer l'aliment").click();
  await expect(page.getByRole('heading', { name: 'Peut-être plutôt' })).toBeVisible();
  await checkScreen(page, 'correction-alternatives');
  await button(page, 'boulgour').click();
  await expect(page.getByRole('searchbox')).toHaveValue('boulgour');
  await expect(button(page, 'boulgour')).toBeHidden();
});
