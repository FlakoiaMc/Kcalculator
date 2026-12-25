import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { putInStock } from '../src/db/stock.ts';
import { openApp } from './app.ts';
import { photoOf } from './bibliotheque.ts';
import { checkScreen } from './ecran.ts';
import { mockDay, today } from './maquette.ts';

/** Les résultats et les filtres des recettes (R17, R19 à R22), sur les seize recettes de bibliotheque.ts. */
const NOW = `${today}T14:30`;
const screen = (page: Page) => page.getByRole('region', { name: 'Recettes' });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Filtres' });
const field = (page: Page) => screen(page).getByRole('searchbox', { name: 'Chercher une recette' });
const count = (page: Page) => screen(page).getByRole('status');
const cards = (page: Page) => screen(page).getByRole('listitem').getByRole('button').filter({ hasText: 'kcal' });
const card = (page: Page, name: string) => cards(page).filter({ hasText: name });
const names = (page: Page) => cards(page).locator('> :nth-child(2)').allInnerTexts();
const chips = (page: Page) => screen(page).getByRole('list', { name: 'Filtres en cours' }).getByRole('button');
const see = (page: Page) => sheet(page).getByRole('button', { name: /^Voir / });
const filter = (page: Page, name: string) => sheet(page).getByRole('button', { name, exact: true });
const toggle = (page: Page, name: string) => sheet(page).getByRole('switch', { name });

const openTab = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
/** Les 26 lettres se téléchargent l'une après l'autre : sur une machine chargée, plus qu'un toucher n'attend. */
const arrived = (page: Page) => expect(page.getByRole('main').getByRole('heading', { name: 'Selon ton envie' })).toBeVisible({ timeout: 20_000 });
/** Le champ de l'onglet n'en a que l'air : le toucher ouvre les résultats. */
const touchField = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Plat, ingrédient, envie' }).first().click();

async function openResults(page: Page, seed?: (db: Db) => Promise<void>): Promise<void> {
  await openApp(page, { now: NOW, library: true, ...(seed && { seed }) });
  await openTab(page);
  await arrived(page);
  await touchField(page);
  await expect(count(page)).toHaveText(/^\d+ recettes?$/);
}
async function openFilters(page: Page): Promise<void> {
  await screen(page).getByRole('button', { name: /^Filtres/ }).click();
  await expect(see(page)).toBeVisible();
}

test('R19 les résultats suivent la frappe : le titre, puis les ingrédients, puis les catégories', async ({ page }) => {
  await openResults(page);
  await expect(count(page)).toHaveText('16 recettes');
  await field(page).fill('saumon');
  await expect(count(page)).toHaveText('3 recettes');
  await field(page).fill('fenouil');
  await expect(count(page)).toHaveText('1 recette');
  expect(await names(page)).toEqual(['Saumon au four, fenouil et tomates']);
  await field(page).fill('mousaka');
  await expect(count(page)).toHaveText('2 recettes');
  await screen(page).getByRole('button', { name: 'Effacer' }).click();
  await expect(count(page)).toHaveText('16 recettes');
  await expect(field(page)).toBeFocused();
});

test('R21 une carte dit le nom, les calories d’une part, les minutes et deux catégories, celle du filtre d’abord', async ({ page }) => {
  await openResults(page);
  const salad = card(page, 'Salade de saumon et avocat');
  await expect(salad).toHaveAccessibleName('Salade de saumon et avocat, 438 kilocalories, 15 minutes, Protéiné, Poisson');
  await openFilters(page);
  await filter(page, 'Méditerranéen').click();
  await see(page).click();
  await expect(salad).toHaveAccessibleName('Salade de saumon et avocat, 438 kilocalories, 15 minutes, Méditerranéen, Protéiné');
  await expect(card(page, 'Moussaka')).toHaveCount(0);
});

test('R21 les résultats se trient par calories, protéines ou temps, et le menu montre l’ordre en cours', async ({ page }) => {
  await openResults(page);
  const sort = async (from: string, to: string) => {
    await screen(page).getByRole('button', { name: `Trier : ${from}` }).click();
    await page.getByRole('dialog', { name: 'Trier' }).getByRole('button', { name: to }).click();
    await expect(screen(page).getByRole('button', { name: `Trier : ${to}` })).toBeVisible();
    return (await names(page))[0];
  };
  expect(await sort('Par pertinence', 'Par calories')).toBe('Soupe crémeuse à la tomate');
  expect(await sort('Par calories', 'Par temps')).toBe('Omelette aux fines herbes');
  expect(await sort('Par temps', 'Par protéines')).toMatch(/Saumon teriyaki|Poivrons farcis/);
  await checkScreen(page, 'recherche-resultats');
});

test('R17 « Low FODMAP strict » montre ce qui passe tel quel, puis ce qui change de 1 à 3 choses, et dit quoi', async ({ page }) => {
  await openResults(page);
  await openFilters(page);
  await toggle(page, 'Low FODMAP strict').click();
  await expect(see(page)).toHaveText('Voir 4 recettes');
  await see(page).click();
  await expect(count(page)).toHaveText('4 recettes');
  await expect(chips(page)).toHaveText(['Low FODMAP']);
  const adapted = screen(page).locator('section', { has: page.getByRole('heading', { name: 'En changeant 1 à 3 choses' }) });
  await expect(cards(page).filter({ hasNot: page.locator('section') })).toHaveCount(4);
  expect((await names(page)).slice(0, 2).sort()).toEqual(['Omelette aux fines herbes', 'Saumon teriyaki au sésame']);
  await expect(adapted.getByRole('button', { name: /^Salade grecque au quinoa et poulet/ })).toContainText('Sans ail');
  await expect(adapted.getByRole('button', { name: /^Moussaka de pommes de terre/ })).toContainText('Sans oignon ; lait sans lactose');
  await expect(adapted.getByText('Low FODMAP adaptée')).toHaveCount(2);
  await expect(card(page, 'Omelette aux fines herbes')).toHaveAccessibleName('Omelette aux fines herbes, 286 kilocalories, 10 minutes, Low FODMAP, Végétarien');
  await checkScreen(page, 'recherche-low-fodmap');

  await field(page).fill('moussaka');
  await expect(count(page)).toHaveText('1 recette');
  await expect(screen(page).getByText('Aucune telle quelle.')).toBeVisible();
  await expect(screen(page).getByRole('heading', { name: 'En changeant 1 à 3 choses' })).toBeVisible();
});

test('R20 le bouton compte en direct ; à zéro il est grisé, et l’appli propose d’enlever le filtre qui bloque', async ({ page }) => {
  await openResults(page);
  await openFilters(page);
  await expect(see(page)).toHaveText('Voir 16 recettes');
  await filter(page, 'Végétarien').click();
  await expect(see(page)).toHaveText('Voir 9 recettes');
  await toggle(page, 'De saison').click();
  await expect(see(page)).toHaveText('Voir 3 recettes');
  await sheet(page).getByRole('radio', { name: '15 min' }).click();
  await expect(see(page)).toHaveText('Voir 0 recette');
  await expect(see(page)).toBeDisabled();
  await checkScreen(page, 'recherche-filtres-zero');
  await sheet(page).getByRole('button', { name: 'Sans “15 min” : 3 recettes' }).click();
  await expect(see(page)).toHaveText('Voir 3 recettes');
  await expect(sheet(page).getByRole('radio', { name: 'Peu importe' })).toBeChecked();
  await sheet(page).getByRole('button', { name: 'Tout effacer' }).click();
  await expect(see(page)).toHaveText('Voir 16 recettes');
  await expect(sheet(page).getByRole('button', { name: 'Tout effacer' })).toBeHidden();
  await expect(sheet(page).getByRole('switch', { checked: true })).toHaveCount(0);
});

test('R20 une puce par filtre allumé, et la toucher l’enlève', async ({ page }) => {
  await openResults(page, mockDay('soir noté'));
  await openFilters(page);
  await toggle(page, 'Low FODMAP strict').click();
  await filter(page, 'Protéiné').click();
  await sheet(page).getByRole('radio', { name: '40 min' }).click();
  await expect(sheet(page).getByText('577 kcal au plus par portion')).toBeVisible();
  await toggle(page, "Tient dans ce qu'il me reste").click();
  await see(page).click();
  await expect(chips(page)).toHaveText(['Low FODMAP', 'Protéiné', '40 min au plus', '577 kcal au plus']);
  await expect(screen(page).getByRole('button', { name: 'Filtres, 4 en cours' })).toBeVisible();
  await expect(count(page)).toHaveText('2 recettes');
  await page.waitForTimeout(450); // un double toucher enlèverait la puce suivante
  await screen(page).getByRole('button', { name: 'Enlever le filtre Protéiné' }).click();
  await expect(chips(page)).toHaveText(['Low FODMAP', '40 min au plus', '577 kcal au plus']);
  await expect(count(page)).toHaveText('3 recettes');
});

test('R20 « Faisable avec mon frigo » attend un frigo ; sans cible, le reste du jour attend une cible', async ({ page }) => {
  await openResults(page);
  await openFilters(page);
  await expect(toggle(page, 'Faisable avec mon frigo')).toBeDisabled();
  await expect(sheet(page).getByText("Scanne d'abord ton frigo")).toBeVisible();
  await expect(toggle(page, "Tient dans ce qu'il me reste")).toBeDisabled();
  await expect(sheet(page).getByText("Choisis d'abord tes cibles")).toBeVisible();
  await checkScreen(page, 'recherche-filtres');
});

test('R20 le frigo plein, « Faisable avec mon frigo » garde ce à quoi il manque deux choses au plus', async ({ page }) => {
  const has = (key: string) => ({ place: 'fridge' as const, key, name: key, food_id: null, seen_on: today });
  await openResults(page, (db) => putInStock(db, ['œuf', 'beurre', 'ciboulette'].map(has)));
  await openFilters(page);
  await toggle(page, 'Faisable avec mon frigo').click();
  await expect(see(page)).not.toHaveText('Voir 16 recettes');
  await see(page).click();
  await expect(chips(page)).toHaveText(['Faisable avec mon frigo']);
  await expect(card(page, 'Omelette aux fines herbes')).toBeVisible();
  await expect(card(page, 'Ratatouille')).toHaveCount(0);
});

test('R19 rien trouvé : l’appli le dit, propose un lien, et d’enlever les filtres s’il y en a', async ({ page }) => {
  await openResults(page);
  await field(page).fill('blanquette');
  await expect(screen(page).getByText('Rien pour “blanquette”.')).toBeVisible();
  await expect(screen(page).getByRole('button', { name: 'Enlever les filtres' })).toHaveCount(0);
  await openFilters(page);
  await filter(page, 'Poisson').click();
  await expect(see(page)).toBeDisabled();
  await page.getByRole('button', { name: 'Fermer' }).click();
  await checkScreen(page, 'recherche-rien');
  await screen(page).getByRole('button', { name: 'Enlever les filtres' }).click();
  await expect(chips(page)).toHaveCount(0);
  await screen(page).getByRole('button', { name: 'Coller un lien' }).click();
  await expect(page.getByRole('region', { name: /lien/i })).toBeVisible();
});

test('R19 le champ de l’onglet ouvre les résultats, clavier prêt ; un aliment ou une envie les ouvre avec de quoi chercher, sans clavier', async ({ page }) => {
  await openResults(page);
  await expect(field(page)).toBeFocused();
  // Ce que viewport.ts pose quand le clavier est là : les onglets et le + attendent dessous.
  const dock = screen(page).getByRole('navigation');
  await expect(dock).toBeVisible();
  await page.locator('#root > div').evaluate((app) => app.toggleAttribute('data-keyboard', true));
  await expect(dock).toBeHidden();
  await expect(screen(page).getByRole('button', { name: 'Ajouter', exact: true })).toBeHidden();
  await page.locator('#root > div').evaluate((app) => app.toggleAttribute('data-keyboard', false));
  await screen(page).getByRole('button', { name: 'Retour' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Végétarien', exact: true }).click();
  await expect(chips(page)).toHaveText(['Végétarien']);
  await expect(count(page)).toHaveText('9 recettes');
  await expect(field(page)).not.toBeFocused();
  await screen(page).getByRole('button', { name: 'Retour' }).click();
  await page.getByRole('main').getByRole('button', { name: 'Poire', exact: true }).click();
  await expect(field(page)).toHaveValue('Poire');
  await expect(field(page)).not.toBeFocused();
  await expect(chips(page)).toHaveCount(0);
  await screen(page).getByRole('button', { name: 'Retour' }).click();
  await touchField(page);
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('');
});

test('R17 toucher une carte ouvre la fiche, sur sa version low FODMAP si c’est elle qui est là', async ({ page }) => {
  const name = 'Salade grecque au quinoa et poulet';
  const version = page.getByRole('region', { name }).getByRole('switch', { name: /^Version low FODMAP/ });
  await openResults(page);
  await card(page, name).click();
  await expect(version).not.toBeChecked();
  await page.getByRole('region', { name }).getByRole('button', { name: 'Retour' }).click();
  await openFilters(page);
  await toggle(page, 'Low FODMAP strict').click();
  await see(page).click();
  await card(page, name).click();
  await expect(version).toBeChecked();
});

test('R20 « Low FODMAP strict » se garde après un relancement ; le texte et les autres filtres s’oublient en quittant l’onglet', async ({ page }) => {
  await openResults(page);
  await openFilters(page);
  await toggle(page, 'Low FODMAP strict').click();
  await filter(page, 'Protéiné').click();
  await see(page).click();
  await field(page).fill('saumon');
  await expect(count(page)).toHaveText('1 recette');
  // Revenir à l'onglet n'oublie rien ; en changer, si.
  await screen(page).getByRole('button', { name: 'Retour' }).click();
  await expect(page.getByRole('main').getByRole('button', { name: 'Filtres, 2 en cours' }).first()).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Accueil' }).click();
  await openTab(page);
  await expect(page.getByRole('main').getByRole('button', { name: 'Filtres, 1 en cours' }).first()).toBeVisible();
  await touchField(page);
  await expect(chips(page)).toHaveText(['Low FODMAP']);
  await expect(count(page)).toHaveText('4 recettes');

  await page.reload();
  await openTab(page);
  await touchField(page);
  await expect(chips(page)).toHaveText(['Low FODMAP']);
  await expect(count(page)).toHaveText('4 recettes');
  await screen(page).getByRole('button', { name: 'Enlever le filtre Low FODMAP' }).click();
  await expect(count(page)).toHaveText('16 recettes');
  await page.reload();
  await openTab(page);
  await expect(page.getByRole('main').getByRole('button', { name: 'Filtres', exact: true }).first()).toBeVisible();
});

test('R20 depuis l’onglet, le bouton ouvre les résultats ; depuis eux, il y revient', async ({ page }) => {
  await openApp(page, { now: NOW, library: true });
  await openTab(page);
  await arrived(page);
  await page.getByRole('main').getByRole('button', { name: 'Filtres' }).first().click();
  await filter(page, 'Poisson').click();
  await expect(see(page)).toHaveText('Voir 4 recettes');
  await see(page).click();
  await expect(count(page)).toHaveText('4 recettes');
  await expect(field(page)).not.toBeFocused();
  await openFilters(page);
  await see(page).click();
  await expect(sheet(page)).toHaveCount(0);
  await screen(page).getByRole('button', { name: 'Retour' }).click();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(screen(page)).toHaveCount(0);
});

test('R20 une envie venue de l’onglet se voit dans la feuille, et s’y enlève ; « Liste » montre les aliments écartés', async ({ page }) => {
  await openApp(page, { now: NOW, library: true });
  await openTab(page);
  await arrived(page);
  await page.getByRole('main').getByRole('button', { name: 'Dessert', exact: true }).click();
  await expect(count(page)).toHaveText('1 recette');
  await openFilters(page);
  await expect(filter(page, 'Dessert')).toHaveAttribute('aria-pressed', 'true');
  await filter(page, 'Dessert').click();
  await expect(see(page)).toHaveText('Voir 16 recettes');
  await filter(page, 'Dessert').click();
  await expect(see(page)).toHaveText('Voir 1 recette');
  await filter(page, 'Liste').click();
  await expect(page.getByRole('heading', { name: 'Toujours écartés' })).toBeVisible();
});

test('R8 sans réseau ni bibliothèque, les résultats disent ce qui manque', async ({ page }) => {
  await openApp(page, { now: NOW });
  await openTab(page);
  await touchField(page);
  await expect(screen(page).getByText('Les recettes se chargent une fois, avec du réseau.')).toBeVisible();
  await expect(screen(page).getByText(/^Rien/)).toHaveCount(0);
  await screen(page).getByRole('button', { name: 'Filtres' }).click();
  await expect(see(page)).toHaveText('Voir les recettes');
});

/** Toute la bibliothèque du dépôt, avec le même riz au saumon partout : de quoi remplir 761 cartes. */
async function serveMany(page: Page): Promise<void> {
  const { recipes } = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as { recipes: { id: string }[] };
  await page.route('https://www.themealdb.com/api/**', (route) => {
    const letter = new URL(route.request().url()).searchParams.get('f')!;
    const meals = recipes
      .filter(({ id }) => 'abcdefghijklmnopqrstuvwxyz'[Number(id) % 26] === letter)
      .map(({ id }) => ({
        ...{ idMeal: id, strMeal: `Recipe ${id}`, strCategory: 'Miscellaneous', strArea: 'Unknown', strInstructions: 'Cook.' },
        ...{ strMealThumb: photoOf(id), strSource: null, strIngredient1: 'Salmon', strMeasure1: '600g', strIngredient2: 'Rice', strMeasure2: '300g' },
      }));
    return route.fulfill({ json: { meals: meals.length ? meals : null }, headers: { 'access-control-allow-origin': '*' } });
  });
}

test('R19 les cartes arrivent par paquets de quarante, avant le bas, sans que la liste saute', async ({ page }) => {
  await openApp(page, { now: NOW });
  await serveMany(page);
  await openTab(page);
  await touchField(page);
  await expect(count(page)).toHaveText(/^7\d\d recettes$/, { timeout: 20_000 });
  await expect(cards(page)).toHaveCount(40);
  const scroller = screen(page).locator('[data-scroll]');
  const seen = await cards(page).nth(30).evaluate((element) => {
    element.scrollIntoView({ block: 'start' });
    return element.getBoundingClientRect().top;
  });
  await expect(cards(page)).toHaveCount(80);
  expect(await cards(page).nth(30).evaluate((element) => element.getBoundingClientRect().top)).toBeCloseTo(seen, 0);
  await scroller.evaluate((element) => (element.scrollTop = element.scrollHeight));
  await expect(cards(page)).toHaveCount(120);
  await scroller.evaluate((element) => (element.scrollTop = 0));
  await field(page).fill('poulet');
  await expect.poll(() => cards(page).count()).toBeLessThanOrEqual(40);
});
