import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { setStar } from '../src/db/dishes.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { addRecipeFood, createRecipe } from '../src/db/recipes.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { STEPS } from './bibliotheque.ts';
import { fakeClaude, lostNetwork } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** La fiche d'une recette et son contrôle low FODMAP (R4, R10 à R14, R16, R17, I21). */
const TODAY = '2026-12-25';
const MOUSSAKA = 'mealdb:53006';
const SALAD = 'mealdb:53011'; // quinoa et poulet : l'ail seul est à retirer
const PIE = 'mealdb:53489'; // le lait se remplace, l'oignon se retire
const SALMON = 'mealdb:52773'; // low FODMAP telle quelle
const FRENCH = ['Laver et couper.', 'Cuire vingt minutes à feu doux.', 'Servir tiède.'];

type Opened = { ref: string; section?: string; adapted?: boolean };

/** L'appli s'ouvre sur cette fiche, comme après une interruption (D4) : ni l'onglet Recettes ni sa recherche ne sont en cause ici. */
async function openOn(page: Page, layer: object, more: { seed?: (db: Db) => Promise<void>; time?: string; library?: boolean; photos?: Record<string, Buffer> } = {}) {
  const { seed, time = '19:10', library = true, photos = {} } = more;
  await openApp(page, {
    ...{ now: `${TODAY}T${time}`, library, photos },
    seed: async (db) => {
      await seed?.(db);
      await writeState(db, 'draft.essai', { value: true, layers: [{ id: 1, ...layer }], day: TODAY, leftOn: TODAY });
    },
  });
}
const openDish = (page: Page, dish: Opened, more?: Parameters<typeof openOn>[2]) => openOn(page, { kind: 'screen', screen: { name: 'dish', ...dish } }, more);

const fiche = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) });
const tiles = (page: Page) => page.getByRole('group', { name: 'Pour une part' });
const ingredients = (page: Page) => page.getByRole('list', { name: 'Ingrédients' }).getByRole('listitem');
const steps = (page: Page) => page.getByRole('list', { name: 'Étapes' }).getByRole('listitem');
const show = (page: Page, name: 'Ingrédients' | 'Étapes') => page.getByRole('radio', { name }).check();
const said = (page: Page) => page.getByRole('status');
const control = (page: Page) => page.getByRole('dialog', { name: 'Low FODMAP' });
const list = (page: Page) => page.getByRole('dialog', { name: 'Modifier la liste' });

const targets = (db: Db) => saveTargets(db, { kcal: 1961, protein: 150, carbs: 192, fat: 66 }, '2026-12-01');
const g = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
const foodOf = async (db: Db, code: string) => (await db.get<{ id: number }>("SELECT id FROM food WHERE source = 'ciqual' AND source_code = ?", [code]))!.id;

test('R11 la fiche dit le nom, les minutes, les portions, la source, les catégories et une part ; combien on cuisine ne change que les poids', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA });
  await expect(fiche(page, 'Moussaka').getByRole('heading', { name: 'Moussaka' })).toBeVisible();
  await expect(page.getByText('30 min')).toBeVisible();
  await expect(page.getByText('4 portions', { exact: true })).toBeVisible();
  const source = page.getByRole('link', { name: 'TheMealDB' });
  await expect(source).toHaveAttribute('href', 'https://www.themealdb.com/meal/53006');
  await expect(source).toHaveAttribute('target', '_blank');
  await expect(source).toHaveAttribute('rel', /noopener/);
  await expect(page.getByText('Protéiné')).toBeVisible();
  const values = ['463', 'kcal', '34\u00a0g', 'Protéines', '24\u00a0g', 'Glucides', '24\u00a0g', 'Lipides'];
  await expect(tiles(page)).toHaveText(values.join(''));
  await expect(ingredients(page)).toContainText(['Pour 4 portions', /Bœuf500\u00a0g/, /Aubergine300\u00a0g/]);
  await button(page, 'Une portion de moins').click();
  await button(page, 'Une portion de moins').click();
  await expect(ingredients(page)).toContainText(['Pour 2 portions', '250\u00a0g', '150\u00a0g']);
  await show(page, 'Étapes');
  await show(page, 'Ingrédients');
  await expect(ingredients(page).first()).toHaveText('Pour 2 portions'); // aller voir les étapes ne change pas ce qu'on cuisine
  await button(page, 'Une portion de moins').click();
  await expect(ingredients(page).first()).toHaveText('Pour 1 portion');
  await expect(button(page, 'Une portion de moins')).toBeDisabled();
  await expect(tiles(page)).toHaveText(values.join(''));
});

test('R11 « Ajouter au soir » note une part servie, revient à l’accueil et l’annonce ; « Annuler » la retire', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA }, { seed: targets });
  await expect(page.getByText('Il te restera 1\u202f498\u00a0kcal')).toBeVisible();
  await button(page, 'Ajouter au soir').click();
  await expect(said(page).filter({ hasText: 'Moussaka ajoutée au soir' })).toBeVisible();
  await expect(fiche(page, 'Moussaka')).toHaveCount(0);
  await expect(page.locator('main button', { hasText: 'kcal restantes' }).first()).toHaveText(/^1\u202f498/);
  await expect(page.getByRole('main').getByText('Moussaka', { exact: true })).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(page.getByRole('main').getByText('Moussaka', { exact: true })).toHaveCount(0);
  await expect(page.locator('main button', { hasText: 'kcal restantes' }).first()).toHaveText(/^1\u202f961/);
});

test('R11 la section est celle d’où l’on vient, sinon celle du moment ; budget dépassé : « de trop » ; sans cible, rien', async ({ page }) => {
  const seed = async (db: Db) => {
    await targets(db);
    const entry = await createEntry(db, { day: TODAY, time: '12:30', name: 'Festin' });
    await addFood(db, entry, await foodOf(db, '6255'), g(700));
  };
  await openDish(page, { ref: MOUSSAKA, section: 'breakfast' }, { seed });
  await expect(button(page, 'Ajouter au matin')).toBeVisible();
  await expect(page.getByText(/^\d+ de trop$/)).toBeVisible();
  await expect(page.getByText('Il te restera')).toHaveCount(0);
});

test('R11 à midi, sans cible : « Ajouter à midi », et rien dessous', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA }, { time: '12:10' });
  await expect(button(page, 'Ajouter à midi')).toBeVisible();
  await expect(page.getByText(/Il te restera|de trop/)).toHaveCount(0);
  await checkScreen(page, 'fiche-recette');
  await page.locator('[data-scroll]').last().evaluate((scroller) => (scroller.scrollTop = 500));
  await checkScreen(page, 'fiche-recette-defilee');
});

test('R14 I21 ouvrir « Étapes » les traduit une fois, et la traduction reste', async ({ page }) => {
  let answer = (_: object) => {};
  const calls = await fakeClaude(page, () => new Promise((resolve) => (answer = resolve)));
  await openDish(page, { ref: MOUSSAKA });
  await expect(ingredients(page).first()).toBeVisible();
  expect(calls).toHaveLength(0); // les ingrédients ne demandent rien
  await show(page, 'Étapes');
  await expect(page.getByText('Traduction en cours')).toBeVisible();
  await expect(steps(page)).toHaveText(STEPS);
  await expect.poll(() => calls.length).toBe(1); // « en cours » se dit avant que l'appel parte
  answer({ etapes: FRENCH });
  await expect(steps(page)).toHaveText(FRENCH);
  await expect(page.getByText(/En anglais|Traduction en cours/)).toHaveCount(0);
  expect(calls.map(({ text }) => text)).toEqual([STEPS.join('\r\n')]);
  await checkScreen(page, 'fiche-etapes');
  await page.reload();
  await show(page, 'Étapes');
  await expect(steps(page)).toHaveText(FRENCH);
  expect(calls).toHaveLength(1);
});

test('I21 une réponse vide ou refusée laisse l’anglais, le dit, et se retente à la demande', async ({ page }) => {
  const answers: object[] = [{ etapes: [] }, { etapes: ['Cuire.'], calories: 300 }, { etapes: FRENCH }];
  const calls = await fakeClaude(page, (_, index) => answers[index]!);
  await openDish(page, { ref: MOUSSAKA });
  await show(page, 'Étapes');
  for (const tries of [1, 2]) {
    await expect(page.getByText("En anglais. La traduction n'a pas abouti.")).toBeVisible();
    await expect(steps(page)).toHaveText(STEPS);
    await show(page, 'Ingrédients');
    await show(page, 'Étapes');
    expect(calls).toHaveLength(tries); // changer d'onglet ne la redemande pas
    await button(page, 'Réessayer').click();
  }
  await expect(steps(page)).toHaveText(FRENCH);
});

test('R14 sans clé, les étapes restent en anglais, et la fiche mène à Réglages', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA });
  await show(page, 'Étapes');
  await expect(page.getByText('En anglais. Avec ta clé Claude, elles se traduisent.')).toBeVisible();
  await expect(steps(page)).toHaveText(STEPS);
  await checkScreen(page, 'fiche-etapes-sans-cle');
  await button(page, 'Ouvrir Réglages').click();
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
});

test('R14 sans réseau, l’anglais aussi ; il revient, la traduction part', async ({ page }) => {
  await fakeClaude(page, () => ({ etapes: FRENCH }));
  const found = await lostNetwork(page);
  await openDish(page, { ref: MOUSSAKA });
  await show(page, 'Étapes');
  await expect(page.getByText('En anglais. Pas de réseau.')).toBeVisible();
  await expect(steps(page)).toHaveText(STEPS);
  await expect(button(page, 'Réessayer')).toBeVisible();
  await found();
  await expect(steps(page)).toHaveText(FRENCH);
});

test('R17 la version low FODMAP : l’ancien nom barré, les calories et les catégories refaites, et c’est elle qui se note', async ({ page }) => {
  await openDish(page, { ref: SALAD, adapted: true });
  const toggle = page.getByRole('switch', { name: 'Version low FODMAP, 1 changement' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(button(page, 'Low FODMAP adaptée')).toBeVisible();
  await expect(page.getByText('Low FODMAP', { exact: true })).toHaveCount(0);
  await expect(ingredients(page).nth(1)).toHaveText(/Ailremplacé par Rien à la placeretiré$/);
  await expect(ingredients(page).nth(1).locator('s')).toHaveText('Ail');
  await checkScreen(page, 'fiche-adaptee');
  const adapted = await tiles(page).innerText();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(button(page, 'Low FODMAP adaptée')).toHaveCount(0);
  await expect(page.locator('s')).toHaveCount(0);
  await expect(tiles(page)).not.toHaveText(adapted);
  await toggle.click();
  await button(page, 'Ajouter au soir').click();
  await expect(said(page).filter({ hasText: /^Salade grecque au quinoa et poulet ajoutée au soir/ })).toBeVisible();
  await page.getByRole('main').getByText('Salade grecque au quinoa et poulet', { exact: true }).click();
  await expect(page.getByText(/quinoa, /i).first()).toBeVisible();
  await expect(page.getByText(/^Ail\b/)).toHaveCount(0);
});

test('R17 les étapes d’une version low FODMAP disent ce qu’il faut y changer ; celles de l’originale, non', async ({ page }) => {
  await fakeClaude(page, () => ({ etapes: FRENCH }));
  await openDish(page, { ref: PIE, adapted: true });
  await show(page, 'Étapes');
  const note = page.getByText("Étapes de la recette d'origine. À changer : lait demi-écrémé, lait sans lactose ; oignon, retiré.", { exact: true });
  await expect(note).toBeVisible();
  await expect(steps(page)).toHaveText(FRENCH); // traduites, elles demandent toujours l'oignon
  expect((await note.boundingBox())!.y).toBeLessThan((await steps(page).first().boundingBox())!.y);
  await checkScreen(page, 'fiche-etapes-adaptee');
  await page.getByRole('switch', { name: /^Version low FODMAP/ }).click();
  await expect(steps(page)).toHaveText(FRENCH);
  await expect(page.getByText(/À changer/)).toHaveCount(0);
});

test('R17 R14 en anglais, les étapes d’une version low FODMAP disent les deux : la langue, puis ce qui change', async ({ page }) => {
  await openDish(page, { ref: SALAD, adapted: true });
  await show(page, 'Étapes');
  await expect(page.getByText('En anglais. Avec ta clé Claude, elles se traduisent.')).toBeVisible();
  await expect(page.getByText("Étapes de la recette d'origine. À changer : ail, retiré.", { exact: true })).toBeVisible();
  await checkScreen(page, 'fiche-etapes-adaptee-sans-cle');
});

test('R17 R13 la page d’un lien dit encore d’ajouter l’ail : la version low FODMAP le rappelle au-dessus', async ({ page }) => {
  const seed = async (db: Db) => {
    await db.run("INSERT INTO recipe (id, name, yield_portions, source, source_ref) VALUES (12, 'Caviar de ma tante', 2, 'link', 'https://www.marmiton.org/recettes/caviar.aspx')");
    await addRecipeFood(db, 12, await foodOf(db, '20002'), g(400));
    await addRecipeFood(db, 12, await foodOf(db, '11000'), g(10));
  };
  await openDish(page, { ref: 'recipe:12', adapted: true }, { seed });
  await show(page, 'Étapes');
  await expect(page.getByText("Étapes de la recette d'origine. À changer : ail, retiré.", { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Voir les étapes sur marmiton.org' })).toBeVisible();
  await checkScreen(page, 'fiche-lien-etapes-adaptee');
});

test('R17 R20 « Low FODMAP strict » ouvre la fiche sur sa version adaptée ; sans lui, sur l’originale', async ({ page }) => {
  await openDish(page, { ref: SALAD }, { seed: (db) => writeState(db, 'fodmap.strict', true) });
  await expect(page.getByRole('switch', { name: /^Version low FODMAP/ })).toHaveAttribute('aria-checked', 'true');
});

test('R16 l’étiquette ouvre le contrôle : tant sur tant, un ingrédient par puce, puis les toujours écartés', async ({ page }) => {
  await openDish(page, { ref: SALMON });
  await button(page, 'Low FODMAP').click();
  await expect(control(page).getByText('4 sur 4')).toBeVisible();
  await expect(control(page).getByRole('list', { name: 'Ingrédients' }).getByRole('listitem')).toHaveCount(4);
  await expect(control(page).getByText('admis')).toHaveCount(4);
  await expect(control(page).getByRole('list', { name: 'Toujours écartés' }).getByRole('listitem')).toContainText([
    ...['Oignon', 'Ail', 'Échalote', 'Poireau', 'Farine de blé', 'Lait', 'Pomme', 'Champignon'],
  ]);
  await expect(control(page).getByText(/Cette liste est générale : ta tolérance se règle avec un médecin ou un diététicien\./)).toBeVisible();
  await checkScreen(page, 'controle-fodmap');
});

test('R16 une recette refusée dit pourquoi, ingrédient par ingrédient', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA });
  await button(page, /^Contrôle low FODMAP/).click();
  await expect(control(page).getByText('5 sur 8')).toBeVisible();
  const chips = control(page).getByRole('list', { name: 'Ingrédients' }).getByRole('listitem');
  await expect(chips.nth(0)).toHaveText(/écarté|plus de/);
  await expect(chips.filter({ hasText: 'Tomate' }).first()).toHaveText(/\d+\u00a0g, plus de 60/);
  await checkScreen(page, 'controle-refusee');
});

test('R16 « Modifier » écarte ou réadmet un aliment ; la recette suit, et la liste d’origine revient', async ({ page }) => {
  await openDish(page, { ref: SALMON });
  await button(page, 'Low FODMAP').click();
  await button(page, 'Modifier la liste').click();
  await checkScreen(page, 'liste-fodmap');
  await list(page).getByRole('searchbox').fill('saumon');
  await expect(list(page).getByRole('switch')).toHaveCount(1);
  await list(page).getByRole('switch', { name: 'Saumon' }).click();
  await expect(list(page).getByRole('switch', { name: 'Saumon · écarté' })).toHaveAttribute('aria-checked', 'false');
  await list(page).getByRole('searchbox').fill('oignon');
  await list(page).getByRole('switch', { name: 'Oignon', exact: true }).click();
  await expect(list(page).getByRole('switch', { name: 'Oignon · réadmis' })).toHaveAttribute('aria-checked', 'true');
  await button(page, 'Terminé').click();
  await expect(control(page).getByText('3 sur 4')).toBeVisible();
  await expect(control(page).getByRole('list', { name: 'Toujours écartés' }).getByRole('listitem').first()).toContainText('Saumon');
  await expect(control(page).getByRole('list', { name: 'Toujours écartés' }).getByText('Oignon')).toHaveCount(0);
  await button(page, 'Modifier la liste').click();
  await button(page, "Revenir à la liste d'origine").click();
  await expect(button(page, "Revenir à la liste d'origine")).toBeDisabled();
  await button(page, 'Terminé').click();
  await expect(control(page).getByText('4 sur 4')).toBeVisible();
});

test('R16 sans recette, la feuille n’a que la liste', async ({ page }) => {
  await openOn(page, { kind: 'sheet', sheet: { name: 'fodmap' } });
  await expect(control(page).getByRole('list', { name: 'Toujours écartés' })).toBeVisible();
  await expect(control(page).getByText(/sur \d/)).toHaveCount(0);
  await expect(control(page).getByRole('list', { name: 'Ingrédients' })).toHaveCount(0);
});

test('R12 modifier une recette de la bibliothèque la copie une fois ; la fiche devient la mienne, avec ses étapes', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA }, { seed: (db) => setStar(db, MOUSSAKA, true) });
  await expect(button(page, 'Retirer des favoris')).toBeVisible();
  await button(page, 'Modifier la recette').click();
  const recipe = page.getByRole('region', { name: 'Recette', exact: true });
  await expect(recipe.getByRole('textbox', { name: 'Nom' })).toHaveValue('Moussaka');
  await recipe.getByRole('textbox', { name: 'Nom' }).fill('Ma moussaka');
  await recipe.getByRole('textbox', { name: 'Nom' }).blur();
  await button(page, 'Retour').click();
  await expect(fiche(page, 'Ma moussaka').getByRole('heading')).toHaveText('Ma moussaka');
  await expect(button(page, 'Retirer des favoris')).toBeVisible();
  await expect(tiles(page)).toContainText('463');
  await expect(page.getByRole('link', { name: 'TheMealDB' })).toBeVisible();
  await show(page, 'Étapes');
  await expect(steps(page)).toHaveText(STEPS);
  await button(page, 'Modifier la recette').click();
  await expect(recipe.getByRole('textbox', { name: 'Nom' })).toHaveValue('Ma moussaka');
});

test('R13 J27 modifiée puis photographiée, elle montre ma photo avant l’assiette de la bibliothèque', async ({ page }) => {
  const photos = { 'a.jpg': Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
  const seed = async (db: Db) => {
    await db.run("INSERT INTO recipe (id, name, photo_file, source, source_ref) VALUES (12, 'Ma moussaka', 'a.jpg', 'mealdb', '53006')");
    await addRecipeFood(db, 12, await foodOf(db, '20002'), g(400));
  };
  await openDish(page, { ref: MOUSSAKA }, { seed, photos });
  await expect(fiche(page, 'Ma moussaka').locator('img').first()).toHaveAttribute('src', /^blob:/);
  await expect(page.getByText('? min')).toBeVisible();
});

test('R12 supprimée, la mienne rend sa place à l’originale', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA });
  await button(page, 'Modifier la recette').click();
  await button(page, 'Supprimer la recette').click();
  await button(page, 'Supprimer').click();
  await expect(fiche(page, 'Moussaka').getByRole('heading')).toHaveText('Moussaka');
  await expect(page.getByRole('region', { name: 'Recette', exact: true })).toHaveCount(0);
});

test('R12 l’étoile se met et s’enlève', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA });
  await button(page, 'Mettre en favori').click();
  await button(page, 'Retirer des favoris').click();
  await expect(button(page, 'Mettre en favori')).toBeVisible();
});

/** Une recette d'un lien : deux aliments, l'un sans calories, l'autre à la pièce. */
const linked = async (db: Db) => {
  await db.run("INSERT INTO recipe (id, name, yield_portions, minutes, source, source_ref) VALUES (12, 'Gratin de ma tante', 2, 45, 'link', 'https://www.marmiton.org/recettes/gratin.aspx')");
  await addRecipeFood(db, 12, await foodOf(db, '20002'), g(400));
  const unknown = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
  await addRecipeFood(db, 12, await createFood(db, { name: 'Sauce du chef', basis: 'piece', unit: null, ...unknown }), { quantity: 1, unit_label: 'pièce', unit_amount: 1 });
};

test('R13 R14 une recette d’un lien renvoie à sa page pour ses étapes ; une valeur inconnue se dit « ? », un total « au moins »', async ({ page }) => {
  await openDish(page, { ref: 'recipe:12' }, { seed: async (db) => (await targets(db), linked(db)) });
  await expect(page.getByRole('link', { name: 'marmiton.org', exact: true })).toHaveAttribute('href', 'https://www.marmiton.org/recettes/gratin.aspx');
  await expect(tiles(page)).toHaveText(/au moins\d+kcal/);
  await expect(ingredients(page).filter({ hasText: 'Sauce du chef' })).toContainText('?\u00a0g');
  await expect(page.getByText(/^Il te restera au plus/)).toBeVisible();
  await checkScreen(page, 'fiche-lien');
  await show(page, 'Étapes');
  const link = page.getByRole('link', { name: 'Voir les étapes sur marmiton.org' });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  await checkScreen(page, 'fiche-lien-etapes');
});

test('R14 une des miennes, sans étapes : pas d’onglet « Étapes » ; elle s’ouvre pour se modifier', async ({ page }) => {
  const mine = async (db: Db) => {
    const id = await createRecipe(db, { name: 'Omelette' });
    await addRecipeFood(db, id, await foodOf(db, '20002'), g(100));
  };
  await openDish(page, { ref: 'recipe:1' }, { seed: mine, library: false });
  await expect(ingredients(page)).toHaveCount(2);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await button(page, 'Modifier la recette').click();
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('Omelette');
  await button(page, 'Supprimer la recette').click();
  await button(page, 'Supprimer').click();
  await expect(page.getByRole('region')).toHaveCount(0); // sa fiche s'en va avec elle : l'accueil
  await expect(page.getByRole('navigation')).toBeVisible();
});

test('R8 la recette pas encore téléchargée, sans réseau, ou effacée : la fiche le dit', async ({ page }) => {
  await openDish(page, { ref: MOUSSAKA }, { library: false });
  await expect(page.getByText('Les recettes se chargent une fois, avec du réseau.')).toBeVisible();
  await expect(button(page, 'Réessayer')).toBeVisible();
  await checkScreen(page, 'fiche-absente');
});

test('R12 une recette effacée n’a plus de fiche, et c’est dit', async ({ page }) => {
  await openDish(page, { ref: 'recipe:99' });
  await expect(page.getByText("Cette recette n'est plus là.")).toBeVisible();
});

test('R16 la feuille couvre la fiche, « Retour » et l’étoile compris', async ({ page }) => {
  await openDish(page, { ref: SALMON });
  await button(page, 'Low FODMAP').click();
  await expect(control(page)).toBeVisible();
  // Le rond de l'étoile est blanc ; derrière le voile de la feuille, il s'assombrit.
  const { x, y } = (await page.locator('section > header > button').last().boundingBox())!;
  const shot = await page.screenshot({ clip: { x: x + 20, y: y + 5, width: 2, height: 2 }, animations: 'disabled' });
  const light = await page.evaluate(async (png) => {
    const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
    canvas.drawImage(picture, 0, 0);
    return canvas.getImageData(0, 0, 1, 1).data[0]!;
  }, shot.toString('base64'));
  expect(light).toBeLessThan(200);
});
