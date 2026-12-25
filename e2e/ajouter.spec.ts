import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { addRecipeFood, createRecipe } from '../src/db/recipes.ts';
import { writeState } from '../src/db/state.ts';
import type { Layer } from '../src/ui/nav.ts';
import { addFood, openApp, plus } from './app.ts';
import { month } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** La feuille d'ajout : chercher, ajouter, copier hier, changer un aliment. */
const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const now = `${TODAY}T12:30`;
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const [EGG, RICE, TOMATO] = ['Oeuf cru', 'Riz blanc, cuit, sans sel ajouté', 'Tomate sans précision, crue (aliment moyen)'];

const sheet = (page: Page) => page.getByRole('dialog');
const field = (page: Page) => page.getByLabel('Chercher un aliment');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** Une liste du champ vide, par son titre ; un groupe de réponses, par son nom. */
const rows = (page: Page, group: string) => sheet(page).locator('section', { has: page.getByRole('heading', { name: group }) }).getByRole('listitem');
const answers = (page: Page, name: string) => sheet(page).getByRole('list', { name, exact: true }).getByRole('listitem');
const open = (page: Page) => plus(page).click();
/** Des rangées dans l'ordre, par ce que VoiceOver en lit : leur image est muette. */
async function expectRows(list: Locator, names: RegExp[]): Promise<void> {
  await expect(list).toHaveCount(names.length);
  for (const [i, name] of names.entries()) await expect(list.nth(i).getByRole('button').first()).toHaveAccessibleName(name);
}

/** Une entrée de fiches Ciqual, 100 g de chaque. */
async function eat(db: Db, day: string, ...codes: string[]) {
  const entryId = await createEntry(db, { day, time: '12:30' });
  let lineId = 0;
  for (const code of codes) {
    const food = await db.get<{ id: number }>('SELECT id FROM food WHERE source_code = ?', [code]);
    lineId = await addLine(db, entryId, food!.id, { quantity: 100, unit_label: 'g', unit_amount: 1 });
  }
  return { entryId, lineId };
}
/** Une feuille déjà ouverte, comme après une interruption (D4). */
const opened = (db: Db, value: string, name: Omit<Extract<Extract<Layer, { kind: 'sheet' }>['sheet'], { name: 'add' }>, 'name'>, day = TODAY) =>
  writeState(db, 'draft.search', { value, layers: [{ id: 1, kind: 'sheet', sheet: { name: 'add', ...name } }], day, leftOn: TODAY });

test('J5 trois aliments, une entrée : le + vide le champ et garde le clavier', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await open(page);
  await expect(field(page)).toHaveAttribute('placeholder', 'Aliment, plat ou recette');
  await expect(page.getByText('Rien dans ce repas')).toBeVisible();
  await addFood(page, 'oeuf', EGG);
  await expect(field(page)).toHaveValue('');
  await expect(field(page)).toBeFocused();
  await addFood(page, 'riz', RICE);
  await addFood(page, 'tomate', TOMATO);
  // 1 œuf, 1 bol de riz, 1 tomate : la première mesure de chacun (A11).
  await expect(page.getByText('Rien dans ce repas')).toHaveCount(0);
  await button(page, '3 aliments · 326 kcal').click();
  await expect(sheet(page)).toBeHidden();
  await expect(button(page, 'Retour')).toBeVisible();
});

test('A12 chaque liste vide dit comment la remplir', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await open(page);
  const lists = { Récents: /Tape le nom d'un aliment/, Favoris: /Mettre en favori/, Recettes: /Enregistrer comme recette/, 'Mes aliments': /d'après son emballage/ };
  for (const [name, text] of Object.entries(lists)) {
    await sheet(page).getByRole('radio', { name }).or(sheet(page).getByRole('tab', { name })).or(button(page, name)).first().click();
    await expect(sheet(page).getByText(text)).toBeVisible();
    await checkScreen(page, `ajouter-vide-${name === 'Mes aliments' ? 'miens' : name.toLowerCase()}`);
  }
  await expect(button(page, 'Créer un aliment')).toBeVisible();
});

test('J5 un double toucher sur le + n’ajoute qu’une fois', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await eat(db, YESTERDAY, '22000', '9104')) });
  await open(page);
  await button(page, `Ajouter ${EGG}`).dblclick();
  await expect(button(page, /^1 aliment ·/)).toBeVisible();
  await page.waitForTimeout(500);
  await button(page, `Ajouter ${RICE}`).click();
  await expect(button(page, /^2 aliments ·/)).toBeVisible();
});

test('J30 J6 le + est sur chaque onglet ; hors de l’accueil, il note aujourd’hui, même si l’accueil montrait hier', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  const tab = (name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
  await button(page, /^mercredi 23 décembre/).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hier');
  await tab('Réglages');
  await expect(plus(page)).toBeVisible();
  await tab('Analyse');
  await addFood(page, 'oeuf', EGG);
  await button(page, 'Terminé').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Analyse');
  await tab('Accueil');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("Aujourd'hui");
  await expect(page.getByRole('button', { name: /^Oeuf cru.*12:30/ })).toBeVisible();
});

test('J6 un aliment ajouté va au jour affiché, à l’heure du moment', async ({ page }) => {
  await openApp(page, { now, seed: (db) => opened(db, 'oeuf', {}, YESTERDAY) });
  await expect(field(page)).toHaveValue('oeuf');
  await addFood(page, 'oeuf', EGG);
  await button(page, 'Terminé').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hier');
  await expect(page.getByRole('button', { name: /^Oeuf cru.*12:30/ })).toBeVisible();
});

test('A11 toucher un résultat l’ajoute et ouvre l’entrée', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await open(page);
  await field(page).fill('oeuf');
  await page.getByRole('button', { name: /^Oeuf cru/ }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(button(page, 'Retour')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Quantité' })).toHaveValue('1');
});

test('A10 A11 champ vide : « Récents », puis en tête des réponses', async ({ page }) => {
  const seed = async (db: Db) => {
    const { entryId } = await eat(db, YESTERDAY, '22000', '9104');
    const pudding = await createFood(db, { ...NOTHING, name: 'Riz au lait maison', basis: 'g', kcal: 130, unit: null });
    await addLine(db, entryId, pudding, { quantity: 125, unit_label: 'g', unit_amount: 1 });
  };
  await openApp(page, { now, seed });
  await open(page);
  await expectRows(rows(page, 'Récents'), [/^Riz au lait/, /^Riz blanc, cuit/, /^Oeuf cru/]);
  await expect(button(page, "Copier d'hier 1 repas")).toBeVisible();
  await checkScreen(page, 'ajouter-vide');
  await field(page).fill('riz');
  await expect(sheet(page).getByRole('heading', { level: 2 })).toHaveText(['Aliments et produits']);
  await expectRows(answers(page, 'Déjà utilisés'), [/^Riz au lait.*125\sg/, /^Riz blanc, cuit.*155\skcal pour 100\sg\s100\sg/]);
  await expect(answers(page, 'Résultats').first().getByRole('button').first()).toHaveAccessibleName(/^Riz blanc, cru/);
  await expect(button(page, 'Créer “riz”')).toBeAttached();
  await checkScreen(page, 'ajouter-resultats');
});

test('A9 rien trouvé : le dit et propose de créer', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await open(page);
  await field(page).fill('xyzzy');
  await expect(page.getByText('Rien pour “xyzzy”.', { exact: true })).toBeVisible();
  await expect(button(page, 'Créer “xyzzy”')).toBeVisible();
  await checkScreen(page, 'ajouter-rien');
});

test('J17 « Copier d’hier » copie, ferme la feuille et l’annonce ; absent dès qu’un texte est tapé', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await eat(db, YESTERDAY, '22000')) });
  await open(page);
  const copy = button(page, "Copier d'hier 1 repas");
  await expect(copy).toBeVisible();
  await field(page).fill('o');
  await expect(copy).toBeHidden();
  await field(page).fill('');
  await copy.click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByText('1 entrée copiée')).toBeVisible();
});

test('J13 « Changer l’aliment » : un toucher remplace la ligne et rouvre l’entrée', async ({ page }) => {
  const seed = async (db: Db) => {
    const { entryId, lineId } = await eat(db, TODAY, '22000', '9104');
    await eat(db, YESTERDAY, '20385');
    await opened(db, '', { entryId, replaceLineId: lineId });
  };
  await openApp(page, { now, seed });
  await expect(page.getByRole('heading', { name: "Changer l'aliment" })).toBeVisible();
  await expect(rows(page, 'Récents')).toHaveCount(3);
  await expect(page.getByText(/Copier d'hier|aliments ·/)).toHaveCount(0);
  await checkScreen(page, 'ajouter-changer');
  await field(page).fill('tomate');
  await page.getByRole('button', { name: /^Tomate sans précision/ }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.getByRole('textbox', { name: 'Quantité' })).toHaveValue('100');
  await expect(page.getByText('Riz blanc')).toHaveCount(0);
});

test('J19 le compte dit « au moins » quand une valeur est inconnue', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await createFood(db, { ...NOTHING, name: 'Granola', basis: 'piece', unit: null })) });
  await addFood(page, 'oeuf', EGG);
  await addFood(page, 'granola', 'Granola');
  await expect(button(page, '2 aliments · au moins 70 kcal')).toBeVisible();
});

test('A11 VoiceOver lit le nom entier, d’un trait, puis ce qu’ajoute le +', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await open(page);
  await field(page).fill('riz blanc cuit');
  await expect(page.getByRole('button', { name: /^Riz blanc, cuit, sans sel ajouté 155.kcal pour 100.g 1 × bol.* 150.g 233.kcal$/ })).toBeVisible();
});

test('R4 R6 A12 champ vide : récents, favoris, recettes et mes aliments, sans rien taper', async ({ page }) => {
  const seed = async (db: Db) => {
    await month(db);
    const cake = await createFood(db, { ...NOTHING, name: 'Gâteau de mamie', basis: 'g', kcal: 380, unit: null });
    const chili = await createRecipe(db, { name: 'Chili du dimanche' });
    await addRecipeFood(db, chili, cake, { quantity: 200, unit_label: 'g', unit_amount: 1 });
  };
  await openApp(page, { now, seed });
  await open(page);
  await expect(rows(page, 'Récents').first()).toBeVisible();
  await checkScreen(page, 'ajouter-plein');
  const tab = (name: string) => sheet(page).getByRole('radio', { name }).check({ force: true });
  await tab('Favoris');
  await expect(page.getByText(/^Aucun favori/)).toBeVisible();
  await checkScreen(page, 'ajouter-favoris');
  await tab('Mes aliments');
  await expectRows(rows(page, 'Mes aliments'), [/^Gâteau de mamie/]);
  await expect(button(page, 'Créer un aliment')).toBeVisible();
  await tab('Recettes');
  await expectRows(rows(page, 'Recettes'), [/^Chili du dimanche 1 aliment 1 part, 200\sg 760\skcal$/]);
  await expect(button(page, 'Créer une recette')).toBeVisible();
  await checkScreen(page, 'ajouter-recettes');
  await button(page, 'Ajouter Chili du dimanche').click();
  await expect(button(page, /^1 aliment · 760.kcal$/)).toBeVisible();
});

test('I4 une phrase met « Détailler avec Claude » en tête des résultats ; un mot, dessous', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kcal.key', 'sk-ant-essai'));
  await openApp(page, { now, seed: async () => {} });
  await open(page);
  await field(page).fill('riz');
  await expect(sheet(page).getByRole('listitem').first()).toContainText('Riz');
  await expect(button(page, 'Détailler avec Claude')).toHaveCount(1);
  await field(page).fill('riz et tomate');
  await expect(sheet(page).getByRole('listitem').first()).toHaveText('Détailler avec Claude');
  await expect(button(page, 'Détailler avec Claude')).toHaveCount(1);
});

test('A16 cinq façons d’ajouter, sans sport ni eau ; la photo tient deux colonnes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // la feuille est posée quand on la mesure
  await openApp(page, { now, seed: async () => {} });
  await open(page);
  const names = ['Photo du plat', 'Code-barres', 'Étiquette', 'Photothèque', 'Décrire'];
  const boxes = await Promise.all(names.map(async (name) => (await button(page, name).boundingBox())!));
  expect(boxes[0]!.width).toBeGreaterThan(boxes[1]!.width * 1.8);
  expect(new Set(boxes.map(({ y }) => Math.round(y))).size).toBe(2);
  await expect(button(page, 'Sport')).toHaveCount(0);
  await expect(sheet(page).getByRole('group', { name: 'Eau' })).toHaveCount(0);
  await checkScreen(page, 'ajouter-tuiles');
});
