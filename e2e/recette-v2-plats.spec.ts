import { expect, test, type Locator, type Page } from '@playwright/test';
import type { FoodInput, Quantity } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { addRecipeFood, createRecipe } from '../src/db/recipes.ts';
import { saveTargets } from '../src/db/targets.ts';
import { loadLibrary, openApp, plus } from './app.ts';
import { fakeClaude, meal as answer } from './claude.ts';
import { openDay } from './maquette.ts';
import { LASAGNE, MOUSSAKA, offProduct, simulateOff } from './off.ts';

/**
 * Recette de la V2, « un plat, d'où qu'il vienne » (étapes 12 et 13), par quelqu'un qui n'a pas écrit l'appli : les chiffres refaits à la main,
 * et ce qui ferait perdre ou fausser un repas. D'abord ce qui casse, ensuite ce qui tient.
 */
const [YESTERDAY, TODAY, TOMORROW] = ['2026-12-23', '2026-12-24', '2026-12-25'];
const now = `${TODAY}T19:35`;
/** Le second plat décomposable de decomposer.cas.json. */
const COD = '3166353931402';
const g = (quantity: number): Quantity => ({ quantity, unit_label: 'g', unit_amount: 1 });
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const fiche = (name: string, kcal: number | null, more: Partial<FoodInput> = {}): FoodInput => ({ ...NOTHING, name, basis: 'g', unit: null, kcal, ...more });

const targets = (db: Db) => saveTargets(db, { kcal: 1961, protein: 192, carbs: 136, fat: 72 }, '2026-12-01');
type Ingredient = [name: string, kcal: number | null, grams: number];
async function recipe(db: Db, name: string, yield_portions: number, cooked_weight: number | null, foods: Ingredient[]): Promise<void> {
  const id = await createRecipe(db, { name, yield_portions, cooked_weight });
  for (const [food, kcal, grams] of foods) await addRecipeFood(db, id, await createFood(db, fiche(food, kcal)), g(grams));
}
/** L'exemple de R3 : 2 400 kcal, 4 portions, 1 200 g cuits. Une portion : 300 g et 600 kcal, faits de 375 g crus. */
const chili = (db: Db) => recipe(db, 'Chili', 4, 1200, [['Haricots maison', 120, 1000], ['Bœuf maison', 240, 500]]);
/** Une sauce qui réduit : 1 200 g crus, 400 g cuits. Une portion : 100 g et 253 kcal, dont 250 g de tomates crues. */
const sauce = (db: Db) => recipe(db, 'Sauce réduite', 4, 400, [['Tomate maison', 20, 1000], ['Bœuf maison', 240, 150], ['Huile maison', 900, 50]]);

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name }).click();
const cards = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('button', { name: /kilocalories|inconnues/ });
const card = (page: Page, name: string) => page.getByRole('main').getByRole('listitem').getByRole('button', { name: new RegExp(`^${name}`) });
const headline = (page: Page, kcal: string) => expect(button(page, new RegExp(`^${kcal.replaceAll(' ', '\\s')}\\skcal restantes`))).toBeVisible();

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Ajouter' });
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const count = (page: Page) => sheet(page).getByRole('button', { name: /^\d+ aliments? ·/ });
const product = (page: Page) => page.getByRole('dialog', { name: 'Produit' });

const meal = (page: Page) => page.getByRole('region', { name: 'Repas', exact: true });
const total = (page: Page) => meal(page).getByRole('group', { name: 'Total du repas' });
const part = (page: Page) => meal(page).getByRole('textbox', { name: 'Ma part' });
const foods = (page: Page) => meal(page).getByRole('list', { name: 'Aliments' }).getByRole('listitem');
const food = (page: Page, name: string) => foods(page).filter({ hasText: name });
const amount = (page: Page, name: string) => food(page, name).getByRole('button', { name: /modifier$/ });
const press = (page: Page, name: string, what: 'Moins' | 'Plus') => food(page, name).getByRole('button', { name: what, exact: true });
const field = (page: Page) => meal(page).getByRole('textbox', { name: 'Quantité' });
const label = (page: Page, text: RegExp) => meal(page).getByText(text);
const kcal = (number: string) => new RegExp(`(^|\\D)${number.replaceAll(' ', '\\s')}\\s*kcal`);
const grams = (number: string) => new RegExp(`(^|\\D)${number.replaceAll(' ', '\\s')}\\sg`);

/** Le nombre entier devant une unité, dans un texte. */
const numberBefore = (text: string, unit: string) => Number(text.match(new RegExp(`([\\d\\s]+)\\s${unit}`))![1]!.replace(/\s/g, ''));
/** Les calories de chaque aliment, additionnées comme on le ferait à la main. */
const sumOfRows = async (page: Page) => (await foods(page).allInnerTexts()).reduce((sum, text) => sum + numberBefore(text, 'kcal'), 0);

async function done(page: Page): Promise<void> {
  await page.getByRole('dialog').getByRole('button', { name: 'Terminé', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
async function pour(page: Page, query: string, name: string): Promise<void> {
  if (!(await search(page).isVisible())) await plus(page).click();
  await search(page).fill(query);
  await button(page, `Ajouter ${name}`).click();
  await expect(search(page)).toHaveValue(''); // écrit
}
/** Un plat, seul dans son repas, puis son écran. */
async function openWith(page: Page, query: string, name: string): Promise<void> {
  await pour(page, query, name);
  await done(page);
  await card(page, name).click();
  await expect(total(page)).toBeVisible();
}
async function find(page: Page, code: string): Promise<void> {
  await button(page, 'Taper le code').click();
  await page.locator('input[inputmode=numeric]').fill(code);
  await button(page, 'Chercher').click();
  await expect(product(page)).toBeVisible();
}
/** Un ou plusieurs emballages dans le même repas, puis son écran. */
async function scan(page: Page, ...codes: string[]): Promise<void> {
  await plus(page).click();
  await button(page, 'Code-barres').click();
  for (const [i, code] of codes.entries()) {
    if (i) await button(page, 'Et un autre').click();
    await find(page, code);
  }
  await product(page).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(product(page)).toHaveCount(0);
  await cards(page).last().click();
  await expect(total(page)).toBeVisible();
}
const PACKS = { [MOUSSAKA]: offProduct(MOUSSAKA, { product_name_fr: 'Moussaka' }), [LASAGNE]: offProduct(LASAGNE), [COD]: offProduct(COD, { product_name_fr: 'Cabillaud au citron' }) };

async function describe(page: Page, phrase: string, then = 'Lire la phrase'): Promise<void> {
  await plus(page).click();
  await button(page, 'Décrire').click();
  await page.getByRole('textbox', { name: 'Décris ton repas' }).fill(phrase);
  await button(page, then).click();
}
/** Ma part, d'un plat à moi : au poids servi (R3). */
async function serve(page: Page, name: string, weight: string): Promise<void> {
  await plus(page).click();
  await sheet(page).getByRole('radio', { name: 'Recettes' }).check({ force: true });
  await button(page, `Plus : ${name}`).click();
  await button(page, 'Choisir ma part').click();
  const portion = page.getByRole('dialog', { name });
  await portion.getByRole('radio', { name: 'Grammes servis' }).click();
  await portion.getByRole('textbox', { name: 'Grammes servis' }).fill(weight);
  await portion.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
async function setPart(page: Page, weight: string): Promise<void> {
  await part(page).fill(weight);
  await part(page).blur();
}
/** Tape un poids à la place de celui d'un aliment, d'un coup. */
async function weigh(page: Page, name: string, weight: string): Promise<void> {
  await amount(page, name).click();
  await field(page).fill(weight);
  await field(page).blur();
  await expect(field(page)).toHaveCount(0);
}
const read = (page: Page, how: 'Pour 100 g' | RegExp) => meal(page).getByRole('radio', { name: how }).click();
/** Une action de ⋯, en haut du repas. */
async function act(page: Page, action: string | RegExp): Promise<void> {
  await meal(page).locator('[data-scroll]').evaluate((scroller) => scroller.scrollTo(0, 0));
  await button(page, 'Plus : Repas').click();
  await page.getByRole('dialog').getByRole('button', { name: action, exact: typeof action === 'string' }).click();
}
async function drop(page: Page, name: string): Promise<void> {
  if (!(await field(page).isVisible())) await food(page, name).getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await button(page, new RegExp(`^Plus : ${name}`)).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(food(page, name)).toHaveCount(0);
}
/** Deux touchers du doigt au même endroit, quoi qu'il arrive entre les deux. */
async function twice(page: Page, target: Locator, gap = 120): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  await page.waitForTimeout(450); // l'écran est posé
  const box = (await target.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(gap);
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(700);
}
/** « Low FODMAP strict », allumé depuis l'onglet Recettes. */
async function strict(page: Page): Promise<void> {
  await tab(page, 'Recettes');
  await page.getByRole('main').getByRole('button', { name: 'Filtres', exact: true }).click();
  await page.getByRole('switch', { name: 'Low FODMAP strict' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Voir \d+ recettes?$/ }).click();
  await tab(page, 'Accueil');
}
const online = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('online')));

// La feuille ne glisse plus quand on la vise.
test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

// ------------------------------------------------------------------- Ce qui casse

for (const [action, left] of [["Revenir à l'étiquette", 13], ['Décomposer', 2]] as const)
  test(`J15 P14 « Annuler » « ${action} » garde la salade ajoutée entre-temps`, async ({ page }) => {
    await simulateOff(page, PACKS);
    const seed = async (db: Db) => {
      await targets(db);
      await addLine(db, await createEntry(db, { day: YESTERDAY, time: '12:30' }), await createFood(db, fiche('Laitue maison', 15)), g(80));
    };
    await openApp(page, { now, seed });
    await scan(page, MOUSSAKA);
    if (action === 'Décomposer') {
      await act(page, "Revenir à l'étiquette");
      await expect(button(page, 'Annuler')).toBeVisible();
      await expect(button(page, 'Annuler')).toHaveCount(0, { timeout: 10_000 });
    }
    await act(page, action);
    await button(page, action === 'Décomposer' ? 'Ajouter un aliment' : /^Avec une salade/).click();
    await button(page, 'Ajouter Laitue maison').click(); // dans « Récents »
    await expect(count(page)).toBeVisible();
    await done(page);
    await expect(food(page, 'Laitue maison')).toHaveCount(1);
    await button(page, 'Annuler').click(); // l'annonce est encore là
    await expect(foods(page), 'la salade tient, comme après « Annuler » la suppression d’une ligne').toHaveCount(left);
    await expect(food(page, 'Laitue maison')).toHaveCount(1);
  });

test('J37 un plat qui réduit : un poids tapé chiffre à chiffre décale sa part d’autant, sans oublier qu’il a été pesé cuit', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), sauce(db)) });
  await openWith(page, 'sauce réduite', 'Sauce réduite');
  await expect(part(page)).toHaveValue('100');
  await expect(total(page)).toContainText(kcal('253'));
  await amount(page, 'Tomate maison').click();
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('260', { delay: 150 }); // « 2 », « 26 », puis « 260 » : 10 g de plus
  await page.keyboard.press('Enter');
  await expect(food(page, 'Tomate maison')).toContainText(grams('260'));
  await expect(part(page), '10 g de tomate de plus, une part de 110 g').toHaveValue('110');
  await setPart(page, '110');
  await expect(total(page)).toContainText(kcal('255'));
});

test('R5 J37 un plat pesé cuit, enregistré comme recette, garde son poids : 250 g en font toujours 500 kcal', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)) });
  await serve(page, 'Chili', '250');
  await card(page, 'Chili').click();
  await expect(part(page)).toHaveValue('250');
  await expect(total(page)).toContainText(kcal('500'));
  await page.getByLabel('Nom').fill('Chili du dimanche');
  await page.getByLabel('Nom').blur();
  await button(page, 'Enregistrer comme recette').click();
  await expect(page.getByRole('textbox', { name: 'Portions' })).toBeVisible();
  await button(page, 'Retour').click();
  await button(page, 'Terminé').click();
  await pour(page, 'chili du dimanche', 'Chili du dimanche');
  await done(page);
  await card(page, 'Chili du dimanche').last().click();
  await setPart(page, '250');
  await expect(total(page), 'le même plat, le même poids dans l’assiette').toContainText(kcal('500'));
});

test('R20 R16 « Low FODMAP strict » vaut aussi dans la feuille d’ajout : ni ail ni oignon dans ce qu’elle propose', async ({ page }) => {
  await openApp(page, { now, seed: targets, library: true });
  await loadLibrary(page);
  await strict(page);
  await plus(page).click();
  await search(page).fill('omelette');
  await expect(button(page, 'Ajouter Omelette aux fines herbes')).toBeVisible(); // la bibliothèque est là
  await search(page).fill('lentilles');
  await expect(button(page, /^Ajouter Lentille corail/).first()).toBeVisible(); // les réponses sont là
  await page.waitForTimeout(300);
  await expect(button(page, /^Ajouter Lentilles à l.ail/), 'l’onglet Recettes, lui, dit « Rien pour “lentilles”. »').toHaveCount(0);
});

test('J35 la quantité touchée pendant que l’iPhone écrit reste prête à être tapée', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)) });
  await openWith(page, 'chili', 'Chili');
  // + puis la quantité, avant que le + soit relu : la base répond après l'ouverture du champ.
  const [more, quantity] = [await press(page, 'Bœuf maison', 'Plus').elementHandle(), await amount(page, 'Bœuf maison').elementHandle()];
  await page.evaluate(([more, quantity]) => ((more as HTMLElement).click(), (quantity as HTMLElement).click()), [more, quantity]);
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('135');
  await page.keyboard.type('90', { delay: 100 });
  await expect(field(page), '« 90 » remplace « 135 », il ne s’y ajoute pas').toHaveValue('90');
  await page.keyboard.press('Enter');
  await expect(food(page, 'Bœuf maison')).toContainText(grams('90'));
});

test('I9 A16 « Lire la phrase » touché deux fois : le repas s’ouvre à relire, le second toucher ne dit pas « C’est bon »', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)) });
  await plus(page).click();
  await button(page, 'Décrire').click();
  await page.getByRole('textbox', { name: 'Décris ton repas' }).fill('250 g de chili');
  await twice(page, button(page, 'Lire la phrase'));
  await expect(foods(page)).toHaveCount(2);
  await expect(button(page, "C'est bon")).toBeVisible();
  await expect(total(page).getByRole('img', { name: 'environ' })).toBeVisible();
});

test('J31 la section touchée pendant que le plat s’écrit : il va dans celle que montre la feuille', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)) });
  await plus(page).click();
  await search(page).fill('chili');
  const [add, midday] = [await button(page, 'Ajouter Chili').elementHandle(), await sheet(page).getByRole('radio', { name: 'Midi' }).elementHandle()];
  await page.evaluate(([add, midday]) => ((add as HTMLElement).click(), (midday as HTMLElement).click()), [add, midday]);
  await expect(count(page)).toHaveText(/^2 aliments · 600\skcal$/);
  await expect(sheet(page).getByRole('radio', { name: 'Midi' })).toBeChecked();
  await page.waitForTimeout(500);
  await done(page);
  await expect(card(page, 'Chili')).toHaveAccessibleName(/^Chili, 12:30, /);
});

test('P14 deux emballages dans un repas, dont un tel quel : l’étiquette dit de qui elle parle', async ({ page }) => {
  await simulateOff(page, PACKS);
  await openApp(page, { now, seed: targets });
  await scan(page, MOUSSAKA, COD);
  await expect(label(page, /^Moussaka, étiquette : 384\skcal pour 300\sg$/)).toBeVisible();
  await expect(label(page, /^Cabillaud au citron, étiquette : 423\skcal pour 300\sg$/)).toBeVisible();
  await act(page, "Revenir à l'étiquette : Moussaka");
  await expect(food(page, 'Moussaka')).toHaveCount(1);
  await expect(page.getByLabel('Nom')).toHaveValue('Moussaka');
  await expect(label(page, /étiquette : 423/i), 'sous le nom « Moussaka », celle du cabillaud').toHaveText(/^Cabillaud au citron/);
});

test('J37 R4 deux plats dans un repas : leur ordre ne change pas le poids de la part', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)), library: true });
  await loadLibrary(page);
  const weights: string[] = [];
  for (const names of [['Chili', 'Moussaka'], ['Moussaka', 'Chili']]) {
    for (const name of names) {
      await pour(page, name, name);
      await page.waitForTimeout(600); // un second + aussitôt ne compterait pas (J5)
    }
    await done(page);
    await cards(page).last().click();
    await expect(total(page)).toContainText(kcal('1 063'));
    weights.push(await part(page).inputValue());
    await button(page, 'Terminé').click();
    await expect(meal(page)).toHaveCount(0);
  }
  expect(weights, 'un chili de 300 g et une moussaka de 429 g').toEqual(['729', '729']);
});

test('J2 J36 pour 100 g, un aliment porté à 100 g : les autres ne s’écrivent jamais zéro', async ({ page }) => {
  await openDay(page, 'soir noté');
  await card(page, 'Moussaka').click();
  await read(page, 'Pour 100 g');
  await weigh(page, 'Bœuf haché', '100');
  await expect(food(page, 'Bœuf haché')).toContainText(grams('100'));
  for (const text of await foods(page).allInnerTexts()) expect.soft(text).not.toMatch(/(^|\D)0\sg/);
});

// -------------------------------------------------------------------- Ce qui tient

test('R10 A18 J27 S4 A10 une moussaka : 463 kcal sur sa carte, dans le repas, le journal, la jauge, l’analyse et « Récents »', async ({ page }) => {
  await openApp(page, { now, seed: targets, library: true });
  await loadLibrary(page);
  await plus(page).click();
  await search(page).fill('moussaka');
  await expect(sheet(page).getByRole('listitem').filter({ hasText: /^.*Moussaka\s*1 part/s }).first()).toContainText(kcal('463'));
  await button(page, 'Ajouter Moussaka').click();
  await expect(count(page)).toHaveText(/^8 aliments · 463\skcal$/);
  await done(page);
  await expect(card(page, 'Moussaka')).toHaveAccessibleName(/^Moussaka, 19:35, 463 kilocalories$/);
  await headline(page, '1 498'); // 1 961 − 463
  await card(page, 'Moussaka').click();
  // Quatre parts : bœuf 500 g crus, soit 112 g servis ; aubergine 300 g, 63 g. Une part : 429 g, P 34, G 24, L 24.
  await expect(part(page)).toHaveValue('429');
  for (const [name, weight] of [['Boeuf', '112'], ['Aubergine', '63'], ['Yaourt', '38'], ['Pomme de terre', '86']] as const) await expect(food(page, name)).toContainText(grams(weight));
  for (const macro of [/34\sg\s*Protéines/, /24\sg\s*Glucides/, /24\sg\s*Lipides/]) await expect(total(page)).toContainText(macro);
  expect(Math.abs((await sumOfRows(page)) - 463), 'chaque rangée arrondie à l’unité').toBeLessThanOrEqual(4);
  await button(page, 'Terminé').click();
  await page.clock.setSystemTime(new Date(`${TOMORROW}T08:30`));
  await page.reload();
  await tab(page, 'Analyse');
  await expect(page.getByRole('row', { name: /^jeudi 24 décembre 463\skcal/ })).toBeAttached();
  await tab(page, 'Accueil');
  await plus(page).click();
  await expect(sheet(page).getByRole('listitem').filter({ hasText: 'Moussaka' })).toHaveText(/Hier soir\s*8 aliments\s*463\skcal/);
});

test('J36 J3 J15 pour 100 g puis dans ma part : un aliment changé, un autre retiré, « Annuler » ; rien ne se perd', async ({ page }) => {
  await openDay(page, 'soir noté');
  await card(page, 'Moussaka').click();
  await read(page, 'Pour 100 g');
  await amount(page, 'Bœuf haché').click();
  await page.keyboard.type('34', { delay: 60 }); // sans quitter le champ, puis l'appli se ferme
  await expect(total(page)).toContainText(kcal('392'));
  await page.waitForTimeout(600); // la base de repli s'écrit un peu après
  await page.reload();
  if (!(await meal(page).isVisible())) await card(page, 'Moussaka').click();
  await expect(part(page)).toHaveValue('300');
  await expect(food(page, 'Bœuf haché')).toContainText(grams('102'));
  await expect(food(page, 'Aubergine')).toContainText(grams('63'));
  await drop(page, 'Bœuf haché');
  await expect(part(page)).toHaveValue('198');
  await setPart(page, '99');
  await expect(food(page, 'Aubergine')).toContainText(grams('31'));
  await button(page, 'Annuler').click();
  await expect(food(page, 'Bœuf haché'), 'rendu à la moitié, comme les autres').toContainText(grams('51'));
  await expect(part(page)).toHaveValue('150');
  await expect(total(page)).toContainText(kcal('196'));
});

test('J36 un aliment porté à 100 g par erreur, puis remis : les autres retrouvent leurs proportions', async ({ page }) => {
  await openDay(page, 'soir noté');
  await card(page, 'Moussaka').click();
  await read(page, 'Pour 100 g');
  await weigh(page, 'Bœuf haché', '100');
  await expect(part(page)).toHaveValue('300');
  await weigh(page, 'Bœuf haché', '150'); // au plus 100
  await expect(food(page, 'Bœuf haché')).toContainText(grams('100'));
  await weigh(page, 'Bœuf haché', '24');
  await expect(foods(page)).toHaveCount(8);
  await expect(total(page)).toContainText(kcal('343'));
  await read(page, /^Dans ma part/);
  await expect(food(page, 'Aubergine')).toContainText(grams('72'));
});

test('R3 J37 J20 J16 J18 un chili pesé cuit : 250 g, 500 kcal ; changé, copié, supprimé puis rendu, il garde son poids', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)) });
  await serve(page, 'Chili', '250');
  await headline(page, '1 461');
  await card(page, 'Chili').click();
  await expect(part(page)).toHaveValue('250');
  await read(page, 'Pour 100 g');
  await expect(food(page, 'Haricots maison')).toContainText(grams('83')); // 250 g crus dans 300 g cuits
  await expect(total(page)).toContainText(kcal('500'));
  await read(page, /^Dans ma part/);
  await press(page, 'Bœuf maison', 'Plus').click();
  await expect(part(page)).toHaveValue('260');
  await expect(total(page)).toContainText(kcal('524'));
  await press(page, 'Bœuf maison', 'Moins').click();
  await expect(part(page)).toHaveValue('250');
  await button(page, 'Noter à nouveau').click();
  await expect(page.getByText(/^Noté aujourd'hui/)).toBeVisible();
  await button(page, 'Supprimer').click();
  await expect(cards(page)).toHaveCount(1);
  await headline(page, '1 461');
  await button(page, 'Annuler').click();
  await expect(cards(page)).toHaveCount(2);
  await headline(page, '961');
  for (const one of [cards(page).first(), cards(page).last()]) {
    await one.click();
    await expect(part(page)).toHaveValue('250');
    await expect(total(page)).toContainText(kcal('500'));
    await button(page, 'Terminé').click();
    await expect(meal(page)).toHaveCount(0);
  }
  // J20 : 300 kcal voulues, soit 150 g.
  await cards(page).last().click();
  await total(page).getByRole('button', { name: /^Calories/ }).click();
  await page.getByRole('textbox', { name: 'Calories' }).fill('300');
  await page.getByRole('textbox', { name: 'Calories' }).blur();
  await expect(part(page)).toHaveValue('150');
  await expect(food(page, 'Haricots maison')).toContainText(grams('125'));
});

test('J3 R4 A10 P14 dans un repas à 150 g, un plat repris et un plat scanné s’ajoutent entiers, à ma part', async ({ page }) => {
  await simulateOff(page, PACKS);
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)), library: true });
  await loadLibrary(page);
  await openWith(page, 'moussaka', 'Moussaka');
  await setPart(page, '150');
  await expect(total(page)).toContainText(kcal('162'));
  await button(page, 'Ajouter un aliment').click();
  await pour(page, 'chili', 'Chili');
  await done(page);
  await expect(total(page)).toContainText(kcal('762')); // 162 + 600
  await button(page, 'Ajouter un aliment').click();
  await button(page, 'Code-barres').click();
  await find(page, MOUSSAKA);
  await product(page).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(foods(page)).toHaveCount(8 + 2 + 12);
  await expect(total(page)).toContainText(kcal('1 124')); // + 362
  await expect(label(page, /^Étiquette : 384\skcal pour 300\sg$/)).toBeVisible();
  await act(page, "Revenir à l'étiquette");
  await expect(foods(page)).toHaveCount(8 + 2 + 1);
  await expect(total(page)).toContainText(kcal('1 146')); // 384 à la place de 362
  await button(page, 'Terminé').click();
  await headline(page, '815');
});

test('P13 P14 à 150 g, une ligne changée : l’étiquette suit le poids, y revenir puis décomposer aussi ; hier, copié, reste lui-même', async ({ page }) => {
  await simulateOff(page, PACKS);
  await openApp(page, { now, seed: targets });
  await scan(page, MOUSSAKA);
  await expect(total(page)).toContainText(kcal('362'));
  await setPart(page, '150');
  await expect(label(page, /^Étiquette : 192\skcal pour 150\sg$/)).toBeVisible();
  await press(page, 'Aubergine', 'Plus').click();
  await expect(label(page, /^Étiquette : 205\skcal pour 160\sg$/)).toBeVisible(); // 128 × 1,6
  await act(page, "Revenir à l'étiquette");
  await expect(total(page)).toContainText(kcal('205'));
  await expect(meal(page).getByText(/^1 part = 300\sg, 128\skcal pour 100\sg$/)).toBeVisible();
  await act(page, 'Décomposer');
  await expect(foods(page)).toHaveCount(12);
  await expect(part(page)).toHaveValue('160');
  await button(page, 'Terminé').click();
  await page.clock.setSystemTime(new Date(`${TOMORROW}T08:30`));
  await page.reload();
  await button(page, "Copier d'hier").click();
  await card(page, 'Moussaka').click();
  await expect(label(page, /^Étiquette : 205\skcal pour 160\sg$/)).toBeVisible();
  await act(page, "Revenir à l'étiquette");
  await expect(total(page)).toContainText(kcal('205'));
  await button(page, 'Terminé').click();
  await headline(page, '1 756');
  await button(page, /^jeudi 24 décembre/).click();
  await headline(page, '1 768'); // 193 : hier, décomposé, n'a pas bougé
});

test('P14 deux fois le même emballage : une étiquette pour les deux, et revenir en fait une ligne de 600 g', async ({ page }) => {
  await simulateOff(page, PACKS);
  await openApp(page, { now, seed: targets });
  await scan(page, MOUSSAKA, MOUSSAKA);
  await expect(total(page)).toContainText(kcal('724'));
  await expect(label(page, /^Étiquette : 768\skcal pour 600\sg$/)).toBeVisible();
  await act(page, "Revenir à l'étiquette");
  await expect(total(page)).toContainText(kcal('768'));
});

test('P14 revenue à son étiquette, une moussaka ne se redécompose pas toute seule, ni en ligne, ni relancée', async ({ page }) => {
  await simulateOff(page, PACKS);
  await openApp(page, { now, seed: targets });
  await scan(page, MOUSSAKA);
  await act(page, "Revenir à l'étiquette");
  await expect(total(page)).toContainText(kcal('384'));
  await online(page);
  await page.waitForTimeout(800);
  await expect(total(page)).toContainText(kcal('384'));
  await page.reload();
  await online(page);
  await page.waitForTimeout(800);
  await expect(card(page, 'Moussaka')).toHaveAccessibleName(/384 kilocalories/);
});

/** La moussaka de l'emballage, connue comme par le pack : ses valeurs et sa part, pas encore sa liste. */
async function packaged(db: Db): Promise<void> {
  await targets(db);
  const { lastId } = await db.run(
    "INSERT INTO food (source, source_code, name, brand, basis, kcal, protein, carbs, fat, is_dish) VALUES ('off', ?, 'Moussaka', 'Fleury Michon', 'g', 128, 7.7, 6.6, 7.6, 1)",
    [MOUSSAKA],
  );
  await db.run("INSERT INTO food_unit (food_id, label, kind, amount, origin, position) VALUES (?, 'part (300 g)', 'autre', 300, 'package', 0)", [lastId]);
}
for (const [what, touch, weight, name] of [
  ['sa quantité', (page: Page) => setPart(page, '0,5'), '150', 'Moussaka'],
  ['son nom', (page: Page) => page.getByLabel('Nom').fill('Moussaka du bureau'), '300', 'Moussaka du bureau'],
] as const)
  test(`P13 la liste arrive alors que j’ai touché ${what} : le repas reste tel quel, « Décomposer » suit mon choix`, async ({ page }) => {
    let network = false;
    const asked = await simulateOff(page, PACKS, () => !network);
    await openApp(page, { now, seed: packaged });
    await scan(page, MOUSSAKA);
    await touch(page);
    await expect(total(page)).toContainText(kcal(weight === '150' ? '192' : '384')); // écrit
    const before = await total(page).innerText();
    network = true;
    const calls = asked.length;
    await online(page);
    await expect.poll(() => asked.length).toBeGreaterThan(calls);
    await page.waitForTimeout(500);
    expect(await total(page).innerText()).toBe(before);
    await button(page, 'Décomposer').first().click();
    await expect(foods(page)).toHaveCount(12);
    await expect(part(page)).toHaveValue(weight);
    await expect(page.getByLabel('Nom')).toHaveValue(name);
  });

test('A16 J37 décrire sans Claude un plat à moi pesé cuit : au poids, en parts, à côté d’un autre', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)), library: true });
  await loadLibrary(page);
  for (const [phrase, name, sum, weight] of [
    ['250 g de chili', 'Chili', '500', '250'],
    ['1,5 part de chili', 'Chili', '900', '450'],
    ["la moitié d'une moussaka", 'Moussaka', '232', '215'],
    ['200 g de moussaka et 200 g de chili', 'Moussaka, chili', '616', null], // 216 + 400
  ] as const) {
    await describe(page, phrase);
    await expect(total(page), phrase).toContainText(kcal(sum));
    await expect(page.getByLabel('Nom')).toHaveValue(name);
    if (weight) await expect(part(page), phrase).toHaveValue(weight);
    await button(page, 'Retour').click();
    await expect(meal(page)).toHaveCount(0);
  }
});

test('R17 A16 R12 « Low FODMAP strict » : cherchée, reprise ou décrite, la salade grecque entre sans son ail', async ({ page }) => {
  await openApp(page, { now, seed: targets, library: true });
  await loadLibrary(page);
  await strict(page);
  const without = async () => {
    await expect(foods(page)).toHaveCount(6);
    await expect(foods(page).filter({ hasText: /\bail\b/i })).toHaveCount(0);
    await expect(total(page)).toContainText(kcal('487'));
    await button(page, 'Retour').click();
    await expect(meal(page)).toHaveCount(0);
  };
  await openWith(page, 'salade grecque', 'Salade grecque au quinoa et poulet');
  await without();
  await plus(page).click();
  await page.waitForTimeout(600); // un second toucher aussitôt ne compterait pas (J5)
  await button(page, 'Ajouter Salade grecque au quinoa et poulet').click(); // dans « Récents »
  await expect(count(page)).toHaveText(/^6 aliments/);
  await done(page);
  await cards(page).last().click();
  await without();
  await describe(page, 'une salade grecque au quinoa et poulet');
  await without();
});

test('J19 J36 un aliment sans valeur dans un plat : « au moins » partout, et sa quantité se change', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), recipe(db, 'Curry', 2, null, [['Pois maison', 120, 400], ['Épice maison', null, 20]])) });
  await pour(page, 'curry', 'Curry');
  await expect(count(page)).toHaveText(/^2 aliments · au moins 240\skcal$/);
  await done(page);
  await expect(button(page, /^au plus 1\s721\skcal restantes/)).toBeVisible();
  await card(page, 'Curry').click();
  await expect(food(page, 'Épice maison')).toContainText(/\?\skcal/);
  await read(page, 'Pour 100 g');
  await weigh(page, 'Épice maison', '20');
  await expect(total(page)).toContainText(/au moins\s*202\s*kcal/); // 80 % de 210 g de pois
  await setPart(page, '100');
  await expect(total(page)).toContainText(/au moins\s*96\s*kcal/);
});

test('double toucher : « Ajouter » d’un emballage, « Revenir à l’étiquette », « Décomposer », « Ajouter au soir », le + d’un plat repris', async ({ page }) => {
  test.slow();
  await simulateOff(page, PACKS);
  await openApp(page, { now, seed: targets, library: true });
  await loadLibrary(page);
  await plus(page).click();
  await button(page, 'Code-barres').click();
  await find(page, MOUSSAKA);
  await twice(page, product(page).getByRole('button', { name: 'Ajouter', exact: true }));
  await expect(cards(page)).toHaveCount(1);
  await headline(page, '1 599');
  await card(page, 'Moussaka').click();
  await button(page, 'Plus : Repas').click();
  await twice(page, page.getByRole('dialog').getByRole('button', { name: "Revenir à l'étiquette", exact: true }));
  await expect(total(page)).toContainText(kcal('384'));
  await expect(button(page, 'Annuler')).toHaveCount(0, { timeout: 10_000 }); // l'annonce couvre « Décomposer » cinq secondes
  await twice(page, button(page, 'Décomposer').first());
  await expect(foods(page)).toHaveCount(12);
  await expect(total(page)).toContainText(kcal('362'));
  await button(page, 'Terminé').click();
  await plus(page).click();
  await search(page).fill('saumon');
  await sheet(page).getByRole('listitem').getByRole('button', { name: /^Saumon au four, fenouil et tomates 1 part/ }).click();
  await twice(page, button(page, 'Ajouter au soir'));
  await expect(count(page)).toHaveText(/^6 aliments · 410\skcal$/);
  await done(page);
  await plus(page).click();
  await twice(page, button(page, 'Ajouter Saumon au four, fenouil et tomates'));
  await expect(count(page)).toHaveText(/^6 aliments · 410\skcal$/);
  await done(page);
  await expect(cards(page)).toHaveCount(3);
  await headline(page, '779'); // 1 961 − 362 − 2 × 410
});

test('D1 J14 l’appli fermée juste après le + d’un plat : ses huit aliments sont là, ou aucun', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'le WebKit de Playwright n’a pas OPFS');
  await openApp(page, { now, storage: 'opfs', library: true });
  await loadLibrary(page);
  let written = 0;
  for (const wait of [0, 10, 25, 60, 200]) {
    await plus(page).click();
    await search(page).fill('moussaka');
    await button(page, 'Ajouter Moussaka').click({ noWaitAfter: true });
    await page.waitForTimeout(wait);
    await page.reload();
    await expect(page.getByRole('navigation', { name: 'Onglets' })).toBeAttached();
    await page.waitForTimeout(600);
    if (await page.getByRole('dialog').count()) await done(page);
    const names = await cards(page).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')));
    for (const name of names) expect(name).toMatch(/^Moussaka, 19:3\d, 463 kilocalories$/);
    written = names.length;
  }
  expect(written, 'au moins la dernière, 200 ms après').toBeGreaterThan(0);
});

test('I14 J3 un plat de Claude mangé à moitié : la correction part de ma part, et y revient', async ({ page }) => {
  const rice = { nom: 'riz blanc', termes: ['riz blanc cuit'], etat: 'cuit' as const };
  const chicken = { nom: 'poulet', termes: ['poulet rôti'], etat: 'cuit' as const };
  const calls = await fakeClaude(page, ({ usage, text }) => {
    if (usage !== 'analyse') return { choix: [] };
    return /faisait/.test(text) ? answer({ ...rice, ligne: 1, grammes: 200, origine: 'donnee' }, { ...chicken, ligne: 2, grammes: 50 }) : answer({ ...rice, grammes: 150 }, { ...chicken, grammes: 100 });
  });
  await openApp(page, { now, seed: targets });
  await describe(page, 'riz au poulet', 'Détailler avec Claude');
  await expect(card(page, 'riz au poulet')).toHaveAccessibleName(/437 kilocalories/);
  await card(page, 'riz au poulet').click();
  await setPart(page, '125');
  await expect(total(page)).toContainText(kcal('218'));
  await button(page, /^Corriger/).click();
  const correction = page.getByRole('dialog', { name: 'Corriger' });
  await correction.getByRole('textbox').fill('le riz faisait 200 g');
  await correction.getByRole('button', { name: 'Envoyer' }).click();
  await expect(correction.getByRole('checkbox').first()).toBeVisible();
  expect(calls.filter(({ usage }) => usage === 'analyse').at(-1)!.text).toMatch(/1\. Riz blanc.*grammes : 75\n2\. Poulet.*grammes : 50/);
  await correction.getByRole('button', { name: 'Appliquer' }).click();
  await expect(food(page, 'Riz blanc')).toContainText(grams('200'));
  await expect(food(page, 'Poulet')).toContainText(grams('50'));
  await expect(total(page)).toContainText(kcal('412')); // 310 + 102
});

test('J31 J6 la section changée en route emporte les deux plats ; le + de Matin reprend un plat à 8 h, « Copier vers » le garde entier', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => (await targets(db), chili(db)), library: true });
  await loadLibrary(page);
  await pour(page, 'moussaka', 'Moussaka');
  await expect(count(page)).toHaveText(/^8 aliments/); // écrit
  await sheet(page).getByRole('radio', { name: 'Midi' }).check({ force: true });
  await page.waitForTimeout(600);
  await pour(page, 'chili', 'Chili');
  await expect(count(page)).toHaveText(/^10 aliments · 1\s063\skcal$/);
  await done(page);
  await expect(card(page, 'Moussaka')).toHaveAccessibleName(/^Moussaka, 12:30, 1 063 kilocalories/);
  await page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Matin', exact: true }) }).getByRole('button', { name: /^Ajouter/ }).click();
  await page.waitForTimeout(600); // un second toucher aussitôt ne compterait pas (J5)
  await button(page, 'Ajouter Moussaka').click();
  await expect(count(page)).toHaveText(/^10 aliments/);
  await done(page);
  await expect(cards(page).first()).toHaveAccessibleName(/^Moussaka, 08:00, 1 063 kilocalories/);
  await cards(page).first().click();
  await act(page, 'Copier vers…');
  await page.getByRole('dialog').getByRole('button', { name: /vendredi 25 décembre/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Copier', exact: true }).click();
  await expect(page.getByText(/^1 entrée copiée/)).toBeVisible();
  await button(page, 'Terminé').click();
  await button(page, /^vendredi 25 décembre/).click();
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, 'Moussaka')).toHaveAccessibleName(/^Moussaka, 08:00, 1 063 kilocalories/);
});

test('J5 minuit passe, la feuille ouverte : le plat va au jour affiché, au soir, et nulle part ailleurs', async ({ page }) => {
  await openApp(page, { now: `${TODAY}T23:59:30`, seed: targets, library: true });
  await loadLibrary(page);
  await plus(page).click();
  await search(page).fill('moussaka');
  await expect(button(page, 'Ajouter Moussaka')).toBeVisible();
  await page.clock.runFor(60_000);
  await button(page, 'Ajouter Moussaka').click();
  await done(page);
  await expect(card(page, 'Moussaka')).toHaveAccessibleName(/^Moussaka, 19:30, 463 kilocalories/);
  await button(page, /^vendredi 25 décembre/).click();
  await expect(cards(page)).toHaveCount(0);
});

test('R13 A18 A10 un lien collé : 598 kcal sur sa fiche, sa carte, son repas, le journal et « Récents »', async ({ page }) => {
  const link = {
    ...{ statut: 'ok', message: '', titre: 'Riz au beurre', portions: 2, portions_estimees: false, minutes: 25 },
    ingredients: [
      { nom: 'riz blanc', termes: [], etat: 'sec', quantite: '300 g', grammes: 300 },
      { nom: 'beurre doux', termes: [], etat: 'inconnu', quantite: '20 g', grammes: 20 },
    ],
  };
  await fakeClaude(page, ({ usage, text }) =>
    usage === 'choix' ? { choix: [...text.matchAll(/^Ligne (\d+)\./gm)].map(([, ligne]) => ({ ligne: Number(ligne), candidat: 1 })) } : link,
  );
  await openApp(page, { now, seed: targets, library: true });
  await loadLibrary(page);
  await tab(page, 'Recettes');
  await button(page, 'Mes recettes').click();
  await button(page, 'Ajouter une recette').click();
  await button(page, 'Coller un lien').click();
  await page.getByRole('textbox', { name: 'Adresse de la recette' }).fill('exemple.fr/riz');
  await button(page, 'Lire la page').click();
  await button(page, 'Enregistrer').click();
  const dish = page.getByRole('region', { name: 'Riz au beurre' });
  await expect(dish).toContainText(kcal('598')); // 150 g crus à 350 kcal, 10 g de beurre à 730
  await dish.getByRole('button', { name: 'Retour' }).click();
  await page.goBack();
  await tab(page, 'Accueil');
  await plus(page).click();
  await search(page).fill('riz au beurre');
  await expect(sheet(page).getByRole('listitem').filter({ hasText: /Riz au beurre\s*1 part, 349\sg\s*598\skcal/ })).toHaveCount(1);
  await button(page, 'Ajouter Riz au beurre').click();
  await done(page);
  await headline(page, '1 363');
  await card(page, 'Riz au beurre').click();
  await expect(total(page)).toContainText(kcal('598'));
  await button(page, 'Terminé').click();
  await plus(page).click();
  await expect(sheet(page).getByRole('listitem').filter({ hasText: 'Riz au beurre' })).toHaveText(/Ce soir\s*2 aliments\s*598\skcal/);
});
