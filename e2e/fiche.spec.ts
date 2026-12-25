import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { check } from '../src/core/quality.ts';
import type { Values } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { addPending } from '../src/db/products.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Corriger une fiche, signaler une valeur douteuse, compléter une ligne. L'entrée se rouvre au lancement (D4). */
const DAY = '2026-12-24';
/** Court : treize chiffres ne tiennent sur aucune ligne à 320 px en texte doublé. */
const CODE = '30000001';
const HUNDRED = { quantity: 100, unit_label: 'g', unit_amount: 1 };
const BAR: Values = { kcal: 250, protein: 10, carbs: 30, fat: 10, fiber: null, sugars: null, salt: null };
const RICE = 'Riz blanc, cuit, sans sel ajouté';

/** Un produit déjà lu, avec le motif écrit à sa lecture (P5). */
const product = async (db: Db, name: string, values: Partial<Values>) => {
  const all = { ...BAR, ...values };
  const { lastId } = await db.run(
    `INSERT INTO food (source, source_code, name, brand, kcal, protein, carbs, fat, quality_note)
     VALUES ('off', ?, ?, 'Marque test', ?, ?, ?, ?, ?)`,
    [CODE, name, all.kcal, all.protein, all.carbs, all.fat, check(all).join(', ') || null],
  );
  return lastId;
};
const rice = async (db: Db) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = '9104'"))!.id;

/** La file des codes cherche dès le lancement (P8) : ici, sans réseau. */
test.beforeEach(({ page }) => page.route('https://world.openfoodfacts.org/**', (route) => route.abort()));

/** Ouvre l'entrée que remplit `fill`, ou la pile d'écrans `stack` posée sur elle. */
async function openEntry(page: Page, fill: (db: Db, entryId: number) => Promise<unknown>, stack?: (entryId: number) => object[]) {
  const seed = async (db: Db) => {
    const entryId = await createEntry(db, { day: DAY, time: '12:30' });
    await fill(db, entryId);
    const layers = stack?.(entryId) ?? [{ id: 1, kind: 'screen', screen: { name: 'entry', entryId } }];
    await writeState(db, 'draft.decor', { value: 0, layers, day: DAY, leftOn: DAY });
  };
  await openApp(page, { now: `${DAY}T13:05`, seed });
  await expect(field(page, 'Nom')).toBeVisible();
}

/** Par rôle : l'écran couvert n'en a plus. */
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const rows = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const act = async (page: Page, name: string, action: string, nth = 0) => {
  await button(page, `Plus : ${name}`).nth(nth).click();
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click();
};

test('P6 corrigée depuis une ligne, la fiche ne change que cette ligne, puis revient à ses valeurs d’origine', async ({ page }) => {
  await openEntry(page, async (db, entryId) => {
    const id = await rice(db);
    await addFood(db, entryId, id, HUNDRED);
    await addFood(db, entryId, id, HUNDRED);
  });
  await act(page, RICE, 'Corriger la fiche');
  await expect(field(page, 'Nom')).toHaveCount(0);
  await expect(page.getByText(/^D'origine/)).toHaveCount(0);
  const head = page.getByRole('group', { name: 'Valeurs pour 100 g' });
  await expect(head).toContainText('🍚');
  await expect(head).toContainText(/155/);
  await field(page, 'Calories').fill('200');
  await expect(page.getByText(/^D'origine : 155.kcal$/)).toBeVisible();
  await button(page, 'Enregistrer').click();
  await expect(rows(page, RICE).nth(0)).toHaveAccessibleName(/ 200 kilocalories$/);
  await expect(rows(page, RICE).nth(1)).toHaveAccessibleName(/ 155 kilocalories$/);

  await act(page, RICE, 'Corriger la fiche');
  await expect(field(page, 'Calories')).toHaveValue('200');
  await checkScreen(page, 'fiche-corrigee');
  await button(page, "Revenir aux valeurs d'origine").click();
  await expect(rows(page, RICE).nth(0)).toHaveAccessibleName(/ 155 kilocalories$/);
  await button(page, 'Annuler').click();
  await expect(rows(page, RICE).nth(0)).toHaveAccessibleName(/ 200 kilocalories$/);
});

test('A19 la fiche d’un produit montre la photo de son emballage, même sans calories', async ({ page }) => {
  const image = 'https://images.openfoodfacts.org/images/products/330/274/004/7534/front_fr.41.200.jpg';
  // Avant d'ouvrir : l'accueil la demande déjà.
  await page.route('https://images.openfoodfacts.org/**', async (route) =>
    route.fulfill({ body: await readFile('doc/specs/v2/maquettes/images/produits/lasagnes.jpg'), headers: { 'access-control-allow-origin': '*' } }),
  );
  await openEntry(page, async (db, entryId) => {
    const id = await product(db, 'Lasagnes à la bolognaise', { kcal: 133 });
    await db.run('UPDATE food SET image_url = ?, kcal = NULL', [image]);
    await addFood(db, entryId, id, HUNDRED);
  });
  await act(page, 'Lasagnes à la bolognaise', 'Corriger la fiche');
  const head = page.getByRole('group', { name: 'Valeurs pour 100 g' });
  await expect(head.locator('img')).toHaveAttribute('src', new RegExp(`#${image}$`));
  await expect(head).toContainText('?');
  await field(page, 'Calories').fill('133');
  await expect(head).toContainText('133');
  await checkScreen(page, 'fiche-emballage');
});

test('P5 une ligne en kilojoules le dit et se corrige d’un geste', async ({ page }) => {
  await openEntry(page, async (db, entryId) => addFood(db, entryId, await product(db, 'Barre céréales', { kcal: 1046 }), HUNDRED));
  await expect(page.getByText('valeurs douteuses', { exact: true })).toBeVisible();
  await rows(page, 'Barre céréales').click();
  await expect(page.getByText(/^1.046.kcal, ce sont sans doute des kilojoules : 250.kcal \?$/)).toBeVisible();
  await checkScreen(page, 'fiche-ligne-douteuse');
  await button(page, 'Corriger').click();
  await expect(rows(page, 'Barre céréales')).toHaveAccessibleName(/ 250 kilocalories$/);
  await expect(page.getByText('valeurs douteuses', { exact: true })).toHaveCount(0);
});

test('P5 la fiche montre le badge et son motif ; « Corriger » remplit les calories', async ({ page }) => {
  await openEntry(page, async (db, entryId) => addFood(db, entryId, await product(db, 'Barre céréales', { kcal: 1046 }), HUNDRED));
  await act(page, 'Barre céréales', 'Corriger la fiche');
  await expect(page.getByRole('note', { name: 'Valeurs douteuses' })).toContainText('sans doute des kilojoules');
  await checkScreen(page, 'fiche-douteuse');
  await button(page, 'Corriger').click();
  await expect(field(page, 'Calories')).toHaveValue('250');
  await expect(page.getByText(/^D'origine : 1.046.kcal$/)).toBeVisible();
  await expect(page.getByRole('note', { name: 'Valeurs douteuses' })).toHaveCount(0);
});

test('P5 une fiche personnelle en kilojoules se corrige aussi depuis sa ligne', async ({ page }) => {
  await openEntry(page, async (db, entryId) => {
    const id = await createFood(db, { ...BAR, name: 'Barre maison', basis: 'g', kcal: 837, protein: 8, carbs: 24, fat: 8, unit: null });
    await addFood(db, entryId, id, HUNDRED);
  });
  await rows(page, 'Barre maison').click();
  await button(page, 'Corriger').click();
  await expect(rows(page, 'Barre maison')).toHaveAccessibleName(/ 200 kilocalories$/);
  await act(page, 'Barre maison', 'Modifier la fiche');
  await expect(field(page, 'Calories')).toHaveValue('200');
});

test('P8 une ligne à compléter le dit, sa quantité s’édite, et « Créer la fiche » la remplit (P7)', async ({ page }) => {
  await openEntry(page, (db, entryId) => addPending(db, entryId, CODE));
  const name = `Produit ${CODE}`;
  await expect(rows(page, name)).toHaveAccessibleName(/calories inconnues, à compléter$/);
  await rows(page, name).click();
  await field(page, 'Quantité').fill('50');
  await expect(page.getByRole('listitem').filter({ hasText: name })).toContainText(/50.g/);
  await checkScreen(page, 'fiche-a-completer');
  await button(page, `Plus : ${name}`).click();
  await expect(button(page, "Changer l'aliment")).toBeVisible();
  await button(page, 'Créer la fiche').click();
  await expect(page.getByText(`Code-barres ${CODE}`)).toBeVisible();
  await field(page, 'Nom').fill('Biscuits');
  await field(page, 'Calories').fill('450');
  await checkScreen(page, 'fiche-creer-code');
  await button(page, 'Enregistrer').click();
  await expect(rows(page, 'Biscuits')).toHaveAccessibleName('Biscuits, 50 grammes, 225 kilocalories');
});

test('P7 créée depuis le scanner, la fiche garde le code : la ligne qui l’attendait se remplit aussi', async ({ page }) => {
  await openEntry(page, (db, entryId) => addPending(db, entryId, CODE), (entryId) => [
    { id: 1, kind: 'sheet', sheet: { name: 'add', entryId } },
    { id: 2, kind: 'screen', screen: { name: 'food', barcode: CODE, seedName: 'Biscuits' } },
  ]);
  await field(page, 'Calories').fill('450');
  await button(page, 'Enregistrer').click();
  await expect(page.getByRole('button', { name: /^2 aliments · 900.kcal$/ })).toBeVisible();
});

test('P6 corrigée depuis un résultat, la fiche ne change aucun repas noté', async ({ page }) => {
  await openEntry(page, async (db, entryId) => addFood(db, entryId, await rice(db), HUNDRED));
  await button(page, 'Ajouter un aliment').click();
  await page.getByRole('searchbox', { name: 'Chercher un aliment' }).fill('riz blanc cuit');
  await act(page, RICE, 'Corriger la fiche');
  await field(page, 'Calories').fill('200');
  await button(page, 'Enregistrer').click();
  await expect(rows(page, `${RICE}.*200.kcal`)).toBeVisible();
  await button(page, 'Terminé').click();
  await expect(rows(page, RICE)).toHaveAccessibleName(/ 155 kilocalories$/);
});
