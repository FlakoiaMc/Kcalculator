import { expect, test, type Page } from '@playwright/test';
import type { FoodInput, LineOrigin, Quantity } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry, type NewEntry } from '../src/db/journal.ts';
import { saveParts } from '../src/db/parts.ts';
import { saveProduct } from '../src/db/products.ts';
import { writeState } from '../src/db/state.ts';
import { readProduct } from '../src/off/product.ts';
import { openApp, plus } from './app.ts';
import { fakeClaude, meal as answer } from './claude.ts';
import { checkScreen } from './ecran.ts';
import { LASAGNE, MOUSSAKA, offProduct, simulateOff } from './off.ts';

/** Le repas ouvert de l'étape 12 : aliment par aliment (J35, J36), ma part (J3, J4), tel quel (A20), l'emballage et son étiquette (P14). */
const DAY = '2026-12-24';
const now = `${DAY}T19:35`;
const g = (quantity: number): Quantity => ({ quantity, unit_label: 'g', unit_amount: 1 });
const fiche = (name: string, more: Partial<FoodInput> = {}): FoodInput => ({
  ...{ name, basis: 'g', unit: null, kcal: 100, protein: 10, carbs: 10, fat: 2, fiber: 1, sugars: 2, salt: 0.1 },
  ...more,
});
/** Un code Ciqual, une fiche à créer, ou un produit d'Open Food Facts ; `read` : sa liste d'ingrédients a été lue, et n'a pas suffi. */
type Line = [food: string | FoodInput | { pack: string; read: boolean }, quantity: Quantity, origin?: LineOrigin];
const MOUSSAKA_LINES: Line[] = [['20002', g(72)], ['6255', g(72)], ['4003', g(57)], ['20358', g(51)], ['19860', g(30)], ['22000', g(9)], ['12120', g(6)], ['17270', g(3)]];
const EGGS: Line = ['22000', { quantity: 2, unit_label: 'œuf sans coquille', unit_amount: 50 }];
const RICE: Line = ['9104', g(150)];
const PART: Quantity = { quantity: 1, unit_label: 'part (300 g)', unit_amount: 300 };
const LASAGNES: Line = [{ pack: LASAGNE, read: true }, PART];

async function foodOf(db: Db, food: Line[0]): Promise<number> {
  if (typeof food === 'string') return (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [food]))!.id;
  if (!('pack' in food)) return createFood(db, food);
  const id = await saveProduct(db, readProduct({ status: 'success', product: offProduct(food.pack, food.pack === MOUSSAKA ? { product_name_fr: 'Moussaka' } : {}) }, food.pack)!);
  if (food.read) await saveParts(db, id, []);
  return id;
}

/** Ouvre ce repas sans passer par l'accueil : la pile d'une saisie interrompue se rouvre au lancement (D4). */
async function openMeal(page: Page, lines: Line[], entry: Partial<NewEntry> = {}): Promise<void> {
  const seed = async (db: Db) => {
    const entryId = await createEntry(db, { day: DAY, time: '19:30', ...entry });
    for (const [food, quantity, origin] of lines) await addFood(db, entryId, await foodOf(db, food), quantity, origin);
    await writeState(db, 'draft.decor', { value: 0, layers: [{ id: 1, kind: 'screen', screen: { name: 'entry', entryId } }], day: DAY, leftOn: DAY });
  };
  await openApp(page, { now, seed });
  await expect(total(page)).toBeVisible();
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const meal = (page: Page) => page.getByRole('region', { name: 'Repas', exact: true });
const total = (page: Page) => meal(page).getByRole('group', { name: 'Total du repas' });
const foods = (page: Page) => meal(page).getByRole('list', { name: 'Aliments' }).getByRole('listitem');
const food = (page: Page, name: string) => foods(page).filter({ hasText: name });
const row = (page: Page, name: string) => food(page, name).getByRole('button', { name: new RegExp(`^${name}`) });
const press = (page: Page, name: string, what: 'Moins' | 'Plus') => food(page, name).getByRole('group', { name: `Quantité de ${name}` }).getByRole('button', { name: what, exact: true });
const amount = (page: Page, name: string) => food(page, name).getByRole('button', { name: /modifier$/ });
const field = (page: Page) => meal(page).getByRole('textbox', { name: 'Quantité' });
const part = (page: Page) => meal(page).getByRole('textbox', { name: 'Ma part' });
const partGroup = (page: Page) => meal(page).getByRole('group', { name: 'Ma part' });
const reading = (page: Page) => meal(page).getByRole('radiogroup', { name: 'Lire les quantités' });
const text = (value: string) => value.replaceAll(' ', '\u00a0');
const toTop = (page: Page) => meal(page).locator('[data-scroll]').evaluate((scroller) => scroller.scrollTo(0, 0));
/** ⋯ est en haut : la barre réduite a pris sa place. */
const act = async (page: Page, action: string) => {
  await toTop(page);
  await button(page, 'Plus : Repas').click();
  await page.getByRole('dialog').getByRole('button', { name: action, exact: true }).click();
};

// ------------------------------------------------------ Aliment par aliment

test('J35 − et + changent un aliment au pas de sa mesure ; − s’arrête au dernier pas', async ({ page }) => {
  await openMeal(page, [EGGS, RICE, ['17270', g(1)]]);
  await press(page, 'Riz blanc', 'Plus').click();
  await expect(food(page, 'Riz blanc')).toContainText(text('160 g'));
  await press(page, 'Riz blanc', 'Moins').click();
  await press(page, 'Riz blanc', 'Moins').click();
  await expect(food(page, 'Riz blanc')).toContainText(text('140 g'));
  await expect(part(page)).toHaveValue('241');
  await press(page, 'Oeuf cru', 'Plus').click();
  await expect(food(page, 'Oeuf cru')).toContainText(`2,5\u00a0×\u00a0œuf sans coquille`);
  await expect(food(page, 'Oeuf cru')).toContainText(text('125 g'));
  await expect(press(page, "Huile d'olive", 'Moins'), 'pour retirer, on balaie').toBeDisabled();
});

test('J35 des touchers rapides sur + s’ajoutent tous', async ({ page }) => {
  await openMeal(page, [EGGS, RICE]);
  const more = press(page, 'Riz blanc', 'Plus');
  for (let i = 0; i < 6; i++) await more.click();
  await expect(food(page, 'Riz blanc')).toContainText(text('210 g'));
  await expect(part(page)).toHaveValue('310');
});

test('J35 J12 la quantité touchée ouvre l’éditeur, prête à être tapée ; « OK » du clavier le referme', async ({ page }) => {
  await openMeal(page, [EGGS, RICE]);
  await amount(page, 'Riz blanc').click();
  await expect(field(page)).toBeFocused();
  await page.keyboard.type('90');
  await page.keyboard.press('Enter');
  await expect(field(page)).toHaveCount(0);
  await expect(food(page, 'Riz blanc')).toContainText(text('90 g'));
  // Changer de mesure garde l'éditeur, même au milieu d'une frappe.
  await amount(page, 'Riz blanc').click();
  await field(page).fill('300');
  await page.getByRole('radio', { name: 'bol de riz cuit' }).evaluate((radio: HTMLInputElement) => radio.click()); // sur iPhone, le champ garde le focus
  await expect(field(page)).toHaveValue('2');
  await amount(page, 'Riz blanc').click();
  await expect(field(page)).toHaveCount(0);
});

test('J35 l’image d’un aliment ouvre son menu ; la rangée ouverte montre son ⋯', async ({ page }) => {
  await openMeal(page, [EGGS, RICE]);
  const picture = (await food(page, 'Riz blanc').locator('span[aria-hidden=true]').first().boundingBox())!;
  await page.mouse.click(picture.x + picture.width / 2, picture.y + picture.height / 2);
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveText(["Changer l'aliment", 'Corriger la fiche', 'Supprimer']);
  await page.keyboard.press('Escape');
  await row(page, 'Riz blanc').click();
  const more = button(page, 'Plus : Riz blanc, cuit, sans sel ajouté');
  await expect(more).toHaveCSS('opacity', '1');
  await expect(press(page, 'Riz blanc', 'Plus'), 'l’éditeur a les siens').toHaveCount(0);
});

test('J35 J8 une ligne seule à laquelle on en ajoute une autre devient un groupe', async ({ page }) => {
  await openMeal(page, [RICE]);
  await expect(button(page, '1 aliment')).toBeVisible();
  await expect(meal(page).getByRole('radio'), 'une seule ligne n’a rien à répartir').toHaveCount(0);
  await button(page, 'Ajouter un aliment').click();
  await page.getByRole('searchbox').fill('oeuf cru');
  await button(page, 'Ajouter Oeuf cru').click();
  await button(page, 'Terminé').click();
  await expect(foods(page)).toHaveCount(2);
  await expect(page.getByLabel('Nom')).toHaveAttribute('placeholder', 'Riz blanc, oeuf cru');
  await expect(reading(page)).toBeVisible();
});

test('partie 6 « 8 aliments » amène la liste sous la barre, qui dit le nom et les calories ; ⋯ revient en haut', async ({ page }) => {
  await openMeal(page, MOUSSAKA_LINES, { name: 'Moussaka' });
  const bar = meal(page).locator('header');
  await expect(bar.locator('[inert]'), 'l’image suffit').toContainText('Moussaka');
  await button(page, '8 aliments').click();
  await expect(bar.locator('[inert]')).toHaveCount(0);
  await expect(bar.getByText('Moussaka')).toBeInViewport();
  await expect(bar).toContainText(/343\skcal/);
  await expect(button(page, 'Plus : Repas')).toBeHidden();
  await expect.poll(async () => (await reading(page).boundingBox())!.y).toBeLessThan(90);
  await checkScreen(page, 'repas-aliments');
  await toTop(page);
  await expect(button(page, 'Plus : Repas')).toBeVisible();
});

// ------------------------------------------------------------ Ma part, 100 g

test('J36 pour 100 g, quantités et calories se lisent pour 100 g ; les totaux restent ceux de ma part', async ({ page }) => {
  await openMeal(page, MOUSSAKA_LINES, { name: 'Moussaka' });
  await reading(page).getByRole('radio', { name: 'Pour 100 g' }).click();
  const beef = food(page, 'steak haché');
  await expect(beef).toContainText(text('24 g'));
  await expect(beef).toContainText(text('57 kcal'));
  await expect(total(page)).toContainText(text('343 kcal'));
  await beef.getByRole('button', { name: 'Plus', exact: true }).click();
  await expect(beef).toContainText(text('34 g'));
  await expect(part(page)).toHaveValue('300');
  await expect(total(page)).toContainText(text('392 kcal'));
  await checkScreen(page, 'repas-pour-100');
});

test('J3 J36 un aliment compté à la pièce, sans poids : ma part se règle en parts, « Pour 100 g » se masque', async ({ page }) => {
  await openMeal(page, [RICE, [fiche('Yaourt maison', { basis: 'piece', kcal: 80 }), { quantity: 1, unit_label: 'pièce', unit_amount: 1 }]]);
  await expect(part(page)).toHaveValue('1');
  await expect(reading(page)).toHaveCount(0);
  await partGroup(page).getByRole('button', { name: 'Plus', exact: true }).click();
  await expect(part(page)).toHaveValue('1,5');
  await expect(food(page, 'Yaourt maison')).toContainText(text('1,5 pièce'));
  await expect(food(page, 'Riz blanc')).toContainText(text('225 g'));
});

test('J4 seul, « Ma part » règle sa quantité, dans sa mesure', async ({ page }) => {
  await openMeal(page, [EGGS]);
  await expect(part(page)).toHaveValue('2');
  await expect(partGroup(page)).toContainText('œuf sans coquille');
  await partGroup(page).getByRole('button', { name: 'Moins', exact: true }).click();
  await expect(food(page, 'Oeuf cru')).toContainText(text('75 g'));
  await expect(total(page)).toContainText(text('105 kcal'));
  await expect(button(page, /^Avec une salade/), 'un œuf n’est pas un plat').toHaveCount(0);
  await expect(button(page, 'Détailler avec Claude')).toHaveCount(0);
});

test('J7 le jour se change par ⋯ ; sa pastille n’est là que si ce n’est pas aujourd’hui', async ({ page }) => {
  await openMeal(page, [EGGS]);
  await expect(button(page, /^Jour,/)).toHaveCount(0);
  await act(page, 'Changer le jour');
  await page.getByRole('dialog').getByRole('button', { name: /23 décembre/ }).click();
  await expect(button(page, 'Jour, Hier')).toBeVisible();
});

test('J28 chaque macro montre sa part des calories', async ({ page }) => {
  await openMeal(page, [RICE, EGGS]);
  await expect(total(page).getByRole('button', { name: /^Glucides, \d+\sg, \d+\s% des calories$/ })).toContainText(/\d+\s%$/);
});

// ------------------------------------------------------------- Tel quel (A20)

test('A20 J4 un plat tel quel : en parts ou en grammes, ce que vaut une part, et sa marque', async ({ page }) => {
  await openMeal(page, [LASAGNES]);
  await expect(meal(page).getByRole('list', { name: 'Aliments' })).toHaveCount(0);
  await expect(meal(page).getByText('Fleury Michon')).toBeVisible();
  await expect(meal(page).getByText(/^1 part = 300\sg, 133\skcal pour 100\sg$/)).toBeVisible();
  await expect(part(page)).toHaveValue('1');
  await partGroup(page).getByRole('button', { name: 'Plus', exact: true }).click();
  await expect(total(page)).toContainText(text('599 kcal'));
  await meal(page).getByRole('radio', { name: 'Grammes' }).click();
  await expect(part(page)).toHaveValue('450');
  await part(page).fill('150');
  await expect(total(page)).toContainText(text('200 kcal'));
  await meal(page).getByRole('radio', { name: 'Parts' }).click();
  await expect(part(page)).toHaveValue('0,5');
  await checkScreen(page, 'repas-tel-quel');
});

test('A20 un plat de Ciqual, sans mesure, ne se compte qu’en grammes ; ses actions sont dans ⋯', async ({ page }) => {
  await openMeal(page, [['25123', g(200)]]);
  await expect(meal(page).getByText(/^\d+\skcal pour 100\sg$/)).toBeVisible();
  await expect(meal(page).getByRole('radio')).toHaveCount(0);
  await expect(part(page)).toHaveValue('200');
  await button(page, 'Plus : Repas').click();
  for (const action of ["Changer l'aliment", 'Corriger la fiche', 'Copier vers…']) await expect(button(page, action)).toBeVisible();
});

const DETAIL = answer(
  { nom: 'pâtes', etat: 'cuit', termes: ['pâtes sèches standard cuites'], grammes: 120, origine: 'supposee' },
  { nom: 'tomate', etat: 'cru', termes: ['tomate crue'], grammes: 110, origine: 'supposee' },
  { nom: 'emmental', termes: ['emmental'], grammes: 70, origine: 'supposee' },
);

test('A20 P14 « Détailler avec Claude » remplace le plat par ses aliments, après accord ; son nom, son étiquette et le retour restent', async ({ page }) => {
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'analyse' ? DETAIL : { choix: [] }));
  await openMeal(page, [LASAGNES]);
  await expect(meal(page).getByText("Sa liste d'ingrédients ne suffit pas.")).toBeVisible();
  await button(page, 'Détailler avec Claude').click();
  const sheet = page.getByRole('dialog', { name: 'Corriger' });
  await expect(sheet.getByRole('textbox')).toHaveValue('Décompose ce plat en ses aliments, pour le même poids total.');
  await sheet.getByRole('button', { name: 'Envoyer' }).click();
  await expect(sheet.getByRole('checkbox', { name: /^Retirée.*Lasagnes/ }), 'le garder compterait deux fois').toBeChecked();
  expect(calls[0]!.text).toContain('Lasagnes à la bolognaise');
  await checkScreen(page, 'repas-detailler');
  await sheet.getByRole('button', { name: 'Appliquer' }).click();
  await expect(foods(page)).toHaveCount(3);
  await expect(page.getByLabel('Nom')).toHaveValue('Lasagnes à la bolognaise');
  await expect(meal(page).getByText(/^Étiquette : 399\skcal pour 300\sg$/)).toBeVisible();
  await act(page, "Revenir à l'étiquette");
  await expect(total(page)).toContainText(text('399 kcal'));
  await expect(meal(page).getByText(/^133\skcal pour 100\sg$|^1 part = 300\sg/)).toBeVisible();
});

test('A20 à côté d’une salade, « Détailler avec Claude » nomme le plat', async ({ page }) => {
  await fakeClaude(page, () => DETAIL);
  await openMeal(page, [LASAGNES, ['20031', g(50)]]);
  await expect(foods(page)).toHaveCount(2);
  await expect(meal(page).getByText("Lasagnes à la bolognaise : sa liste d'ingrédients ne suffit pas.")).toBeVisible();
  await button(page, 'Détailler avec Claude').click();
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue('Décompose « Lasagnes à la bolognaise » en ses aliments, pour le même poids total.');
});

// --------------------------------------------------------- L'emballage (P14)

test('P13 P14 une moussaka scannée : son étiquette sous ses calories ; y revenir puis la décomposer laisse la salade', async ({ page }) => {
  await simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA, { product_name_fr: 'Moussaka' }) });
  await openApp(page, { now, seed: async () => {} });
  await plus(page).click();
  await button(page, 'Code-barres').click();
  await button(page, 'Taper le code').click();
  await page.locator('input[inputmode=numeric]').fill(MOUSSAKA);
  await button(page, 'Chercher').click();
  await page.getByRole('dialog', { name: 'Produit' }).getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('main').getByRole('button', { name: /^Moussaka/ }).click();
  await expect(foods(page)).toHaveCount(12);
  await expect(meal(page).getByText(/^Étiquette : 384\skcal pour 300\sg$/)).toBeVisible();
  await checkScreen(page, 'repas-etiquette');
  await button(page, 'Ajouter un aliment').click();
  await page.getByRole('searchbox').fill('laitue');
  await button(page, 'Ajouter Laitue, crue').click();
  await button(page, 'Terminé').click();
  await expect(foods(page)).toHaveCount(13);
  await act(page, "Revenir à l'étiquette");
  await expect(foods(page), 'le produit en une ligne, et la salade').toHaveCount(2);
  await expect(food(page, 'Moussaka')).toContainText(text('384 kcal'));
  await act(page, 'Décomposer');
  await expect(foods(page)).toHaveCount(13);
  await button(page, 'Annuler').click();
  await expect(foods(page)).toHaveCount(2);
});

test('P14 sans réseau, un emballage pas encore lu reste tel quel ; le réseau revenu, il se décompose', async ({ page }) => {
  let network = false;
  await simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA, { product_name_fr: 'Moussaka' }) }, () => !network);
  await openMeal(page, [[{ pack: MOUSSAKA, read: false }, PART]]);
  await page.context().setOffline(true);
  await expect(meal(page).getByText("Tel quel pour l'instant.")).toBeVisible();
  await expect(button(page, 'Décomposer')).toHaveCount(0);
  network = true;
  await page.context().setOffline(false);
  await button(page, 'Décomposer').click();
  await expect(foods(page)).toHaveCount(12);
  await expect(page.getByLabel('Nom')).toHaveValue('Moussaka');
});

// ------------------------------------------------------------------ À voir

test.describe('à voir', () => {
  test('partie 6 une moussaka et ses huit aliments', async ({ page }) => {
    await openMeal(page, MOUSSAKA_LINES, { name: 'Moussaka' });
    await checkScreen(page, 'repas-moussaka');
    await row(page, 'Pomme de terre').click();
    await expect(field(page)).toBeVisible();
    await checkScreen(page, 'repas-editeur');
  });

  test('I9 à relire : ce qui est à vérifier, supposé, à confirmer', async ({ page }) => {
    await openMeal(page, [['9104', g(2400), 'seen'], ['6255', g(120), 'seen'], ['17270', g(10), 'assumed']], { needs_review: 1, name: 'Riz au bœuf' });
    await expect(button(page, "C'est bon")).toBeVisible();
    await checkScreen(page, 'repas-relecture');
  });
});
