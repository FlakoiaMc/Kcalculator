/** L'onglet Recettes (R7, R8, R21, R22) et « Mes recettes » (R12), sur les seize recettes inventées de bibliotheque.ts. */
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { setStar } from '../src/db/dishes.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { addRecipeFood, createRecipe } from '../src/db/recipes.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { letterAnswer } from './bibliotheque.ts';
import { checkScreen } from './ecran.ts';

/** Le jour des maquettes : l'envie du jour est « Protéiné ». */
const now = '2026-12-25T19:00';
const tab = (page: Page) => page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const section = (page: Page, title: string) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: title, exact: true }) }).last();
const SEASON = 'De saison en décembre';
/** Ce que VoiceOver lit des recettes d'un groupe, dans l'ordre. */
const spoken = (page: Page, title: string) =>
  section(page, title).getByRole('button', { name: /minutes?|durée inconnue/ }).evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!));
/** Leurs noms. */
const dishes = async (page: Page, title: string) => {
  await expect.poll(async () => (await spoken(page, title)).length).toBeGreaterThan(0);
  return (await spoken(page, title)).map((text) => text.replace(/, \d+ kilocal.*/, ''));
};

const targets = (db: Db) => saveTargets(db, { kcal: 2000, protein: 130, carbs: 235, fat: 60 }, '2026-12-01');
const grams = (quantity: number) => ({ quantity, unit_label: 'g', unit_amount: 1 });
/** Un aliment à moi ; `kcal` pour 100 g, null : inconnues. */
const foodOf = (db: Db, name: string, kcal: number | null) =>
  createFood(db, { name, basis: 'g', kcal, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null, unit: null });

test('R7 l’onglet, de haut en bas : chercher et filtrer, le frigo, la saison, les huit envies, celle du jour', async ({ page }) => {
  await openApp(page, { now, library: true, seed: targets });
  await tab(page);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([SEASON, 'Selon ton envie', 'Protéiné']);
  const parts = [
    ...[button(page, 'Mes recettes'), button(page, 'Plat, ingrédient, envie'), button(page, /^Scanner mon frigo/)],
    ...[section(page, SEASON), section(page, 'Selon ton envie'), section(page, 'Protéiné')],
  ];
  const tops = await Promise.all(parts.map(async (part) => (await part.boundingBox())!.y));
  expect(tops).toEqual(tops.toSorted((a, b) => a - b));
  const moods = ['Protéiné', 'Méditerranéen', 'Low FODMAP', 'Léger', '15 min au plus', 'Végétarien', 'Poisson', 'Dessert'];
  await expect(section(page, 'Selon ton envie').getByRole('button')).toHaveText(moods.map((mood) => new RegExp(`^${mood}`))); // puis des dessins, muets
  await expect(page.getByRole('main').getByRole('status')).toHaveCount(0);
  await checkScreen(page, 'recettes-onglet');
});

test('R7 les fruits et légumes de décembre, ceux des recettes d’abord ; en toucher un cherche son nom', async ({ page }) => {
  await openApp(page, { now, library: true });
  await tab(page);
  const foods = section(page, SEASON).getByRole('list').first().getByRole('button');
  await expect(foods.first()).toBeVisible();
  const names = await foods.evaluateAll((all) => all.map((one) => one.lastChild!.textContent!)); // sans le dessin, muet
  expect(names.slice(0, 6)).toEqual(['Carotte', 'Pomme', 'Potiron', 'Épinard', 'Avocat', 'Banane']);
  expect(names).toContain('Kiwi');
  expect(names).toHaveLength(35);
  for (const summer of ['Tomate', 'Courgette', 'Fraise']) expect(names).not.toContain(summer);
  await foods.filter({ hasText: 'Épinard' }).click();
  await expect(page.getByRole('searchbox', { name: 'Chercher une recette' })).toHaveValue('Épinard');
  await expect(button(page, /^Salade de saumon et avocat/)).toBeVisible();
});

test('R7 le champ ouvre les résultats, clavier ouvert ; l’étoile, « Mes recettes » ; la carte du frigo se touche partout', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // la carte ne glisse plus quand on la vise
  await openApp(page, { now, library: true });
  await tab(page);
  await button(page, 'Plat, ingrédient, envie').click();
  await expect(page.getByRole('searchbox', { name: 'Chercher une recette' })).toBeFocused();
  await button(page, 'Retour').click();
  await button(page, 'Mes recettes').click();
  const mine = page.getByRole('heading', { name: 'Mes recettes' });
  await expect(mine).toBeVisible();
  await button(page, 'Retour').click();
  await expect(mine).toHaveCount(0);
  const card = (await page.getByText('Cuisiner avec ce que tu as').boundingBox())!;
  await page.mouse.click(card.x + 4, card.y + 4);
  await expect(page.getByRole('region', { name: 'Mon frigo' })).toBeVisible();
});

test('R7 R20 le bouton des filtres ouvre la feuille et compte ceux qui sont allumés ; « Tout voir » et une envie filtrent', async ({ page }) => {
  await openApp(page, { now, library: true });
  await tab(page);
  await button(page, 'Filtres').click();
  await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, `Tout voir : ${SEASON}`).click();
  await expect(button(page, 'Enlever le filtre De saison')).toBeVisible();
  await button(page, 'Retour').click();
  await expect(button(page, /^Filtres, 1/)).toBeVisible();
  await section(page, 'Selon ton envie').getByRole('button', { name: 'Végétarien' }).click();
  await expect(page.getByRole('list', { name: 'Filtres en cours' }).getByRole('button')).toHaveText(['Végétarien']);
});

test('R21 une carte dit nom, calories, minutes et deux catégories, celle de la rangée d’abord ; elle ouvre sa fiche', async ({ page }) => {
  await openApp(page, { now, library: true });
  await tab(page);
  await expect(button(page, 'Saumon au four, fenouil et tomates, 410 kilocalories, 45 minutes, Protéiné, Poisson')).toBeVisible();
  const soup = button(page, 'Soupe thaïe au potiron, 178 kilocalories, 60 minutes, De saison, Léger');
  await expect(soup).toHaveText(/Soupe thaïe au potiron178.kcal60.minDe saisonLéger$/);
  await soup.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Soupe thaïe au potiron' })).toBeVisible();
});

test('R22 le matin, les petits-déjeuners d’abord ; le soir, les plats ; le lendemain, un autre ordre', async ({ page }) => {
  await openApp(page, { now: '2026-12-30T08:30', library: true }); // l'envie du jour : « Végétarien »
  await tab(page);
  const morning = await dishes(page, 'Végétarien');
  expect(morning[0]).toBe('Pancakes à la banane');
  await page.clock.setSystemTime(new Date('2026-12-30T19:30'));
  await page.reload();
  await tab(page);
  const evening = await dishes(page, 'Végétarien');
  expect(evening.toSorted()).toEqual(morning.toSorted());
  const others = ['Crumble aux pommes et aux mûres', 'Lentilles à l’ail et au thym', 'Pancakes à la banane'];
  expect(evening.slice(-3).toSorted(), 'ni plat, ni soupe, ni salade : en dernier').toEqual(others);
  const season = await dishes(page, SEASON);
  await page.clock.setSystemTime(new Date('2027-01-01T19:30'));
  await page.reload();
  await tab(page);
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(['De saison en janvier', 'Selon ton envie', 'Dessert']);
  expect((await dishes(page, 'De saison en janvier')).toSorted()).toEqual(season.toSorted());
});

test('R18 D5 laissée ouverte d’un mois à l’autre, l’appli change de saison au retour', async ({ page }) => {
  await openApp(page, { now: '2026-05-31T23:55', library: true });
  await tab(page);
  await expect(section(page, 'De saison en mai')).toBeVisible();
  await expect(section(page, 'De saison en mai').getByRole('button', { name: /^Ratatouille/ })).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-06-01T08:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(section(page, 'De saison en juin').getByRole('button', { name: /^Ratatouille/ })).toBeVisible();
});

test('R22 ce qui tient dans le reste du jour passe devant', async ({ page }) => {
  const day = '2026-12-28'; // « Léger »
  const seed = async (db: Db) => {
    await targets(db);
    await addFood(db, await createEntry(db, { day, time: '12:30' }), await foodOf(db, 'Repas', 100), grams(1750));
  };
  await openApp(page, { now: `${day}T19:00`, library: true, seed });
  await tab(page);
  await dishes(page, 'Léger');
  const row = (await spoken(page, 'Léger')).map((text) => Number(/, (\d+) kilocal/.exec(text)![1]));
  expect(Math.max(...row.slice(0, 3))).toBeLessThanOrEqual(250);
  expect(row[3], 'le reste suit').toBeGreaterThan(250);
});

test('R17 R20 « Low FODMAP strict » : ce qui passe, puis les versions adaptées ; une rangée vide ne se montre pas', async ({ page }) => {
  await openApp(page, { now, library: true, seed: (db) => writeState(db, 'fodmap.strict', true) });
  await tab(page);
  expect(await dishes(page, 'Protéiné')).toEqual(['Saumon teriyaki au sésame', 'Salade grecque au quinoa et poulet', 'Moussaka de pommes de terre']);
  await expect(button(page, /^Filtres, 1/)).toBeVisible();
  await expect(button(page, /^Saumon teriyaki/)).toHaveAttribute('aria-label', /Low FODMAP, Protéiné$/);
  await expect(button(page, `Tout voir : ${SEASON}`)).toHaveCount(0);
  await expect(section(page, SEASON).getByRole('button', { name: 'Potiron' })).toBeVisible();
  await expect(section(page, SEASON).getByRole('button', { name: /minutes/ })).toHaveCount(0);
  await checkScreen(page, 'recettes-strict');
  const adapted = button(page, /^Salade grecque/);
  await expect(adapted).toHaveText(/Low FODMAP adaptée/);
  await adapted.click();
  await expect(page.getByRole('switch', { name: /^Version low FODMAP/ })).toBeChecked();
});

test('R8 première fois sans réseau : l’onglet le dit, « Réessayer » charge, « Créer une recette » ouvre la sienne', async ({ page }) => {
  await openApp(page, { now });
  await tab(page);
  const status = page.getByRole('main').getByRole('status');
  await expect(status).toHaveText('Les recettes se chargent une fois, avec du réseau.');
  await expect(page.getByRole('heading', { level: 2 })).toHaveCount(0);
  await checkScreen(page, 'recettes-sans-reseau');
  await page.context().setOffline(true);
  await button(page, 'Réessayer').click();
  await expect(page.getByText('Pas de réseau.')).toBeVisible();
  await page.context().setOffline(false);
  await button(page, 'Créer une recette').click();
  await expect(button(page, 'Ajouter un aliment')).toBeVisible();
  await button(page, 'Retour').click();
  await page.route('https://www.themealdb.com/api/**', (route) => {
    const letter = new URL(route.request().url()).searchParams.get('f')!;
    return route.fulfill({ json: letterAnswer(letter), headers: { 'access-control-allow-origin': '*' } });
  });
  await button(page, 'Réessayer').click();
  await expect(section(page, SEASON)).toBeVisible();
  await expect(status).toHaveCount(0);
});

// ------------------------------------------------------------- Mes recettes

/** Un chili jamais noté, une tarte lue d'une page et notée hier, la moussaka de la bibliothèque modifiée ; et trois étoiles, dont l'originale. */
async function mine(db: Db): Promise<void> {
  const write = async (name: string, foods: [name: string, kcal: number | null, weight: number][], more: Record<string, string | number>) => {
    const id = await createRecipe(db, { name });
    for (const [food, kcal, weight] of foods) await addRecipeFood(db, id, await foodOf(db, food, kcal), grams(weight));
    for (const [column, value] of Object.entries(more)) await db.run(`UPDATE recipe SET ${column} = ? WHERE id = ?`, [value, id]);
  };
  const tart = { yield_portions: 4, minutes: 50, source: 'link', source_ref: 'https://example.org/tarte', last_used_at: '2026-12-24T19:00:00Z' };
  await write('Tarte aux poireaux de Mamie', [['Poireau', 30, 600], ['Œuf', 140, 200]], tart);
  const moussaka = { source: 'mealdb', source_ref: '53006', is_favorite: 1, last_used_at: '2026-12-20T19:00:00Z' };
  await write('Moussaka, moins de viande', [['Aubergine', 35, 400]], moussaka);
  await write('Chili du dimanche', [['Mélange du placard', null, 300]], {});
  for (const ref of ['mealdb:53006', 'mealdb:52959', 'mealdb:52908']) {
    await setStar(db, ref, true);
    await db.run("UPDATE recipe_star SET created_at = ? WHERE ref = ?", [`2026-12-1${ref.at(-1)}T12:00:00Z`, ref]);
  }
}

test('R12 les miennes, la dernière notée d’abord, puis les étoilées ; une recette modifiée remplace l’originale, sans doublon', async ({ page }) => {
  await openApp(page, { now, library: true, seed: mine });
  await tab(page);
  await expect(section(page, SEASON)).toBeVisible();
  await button(page, 'Mes recettes').click();
  await expect.poll(() => spoken(page, 'Les miennes')).toEqual([
    'Tarte aux poireaux de Mamie, 115 kilocalories, 50 minutes, Léger, De saison',
    'Moussaka, moins de viande, 140 kilocalories, durée inconnue, Léger, Low FODMAP',
    'Chili du dimanche, calories inconnues, durée inconnue',
  ]);
  await expect(button(page, /^Chili du dimanche,/)).toHaveText(/\?.kcal\?.min$/);
  await expect.poll(() => spoken(page, 'Étoilées')).toEqual([
    'Saumon au four, fenouil et tomates, 410 kilocalories, 45 minutes, Protéiné, Poisson',
    'Ratatouille, 198 kilocalories, 50 minutes, Léger, Végétarien',
  ]);
  await checkScreen(page, 'recettes-miennes');
  await button(page, /^Tarte aux poireaux de Mamie/).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tarte aux poireaux de Mamie' })).toBeVisible();
});

test('R7 mes recettes d’abord, la bibliothèque ensuite : chaque rangée reste à son début', async ({ page }) => {
  await openApp(page, { now, seed: mine });
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('https://www.themealdb.com/api/**', async (route) => {
    await held;
    const letter = new URL(route.request().url()).searchParams.get('f')!;
    return route.fulfill({ json: letterAnswer(letter), headers: { 'access-control-allow-origin': '*' } });
  });
  await tab(page);
  expect(await dishes(page, SEASON)).toEqual(['Tarte aux poireaux de Mamie']);
  release();
  await expect.poll(() => spoken(page, SEASON).then((all) => all.length)).toBe(4);
  expect((await dishes(page, SEASON))[0]).toBe('Soupe thaïe au potiron');
  const starts = () => page.getByRole('main').getByRole('list').evaluateAll((lists) => lists.map((list) => list.scrollLeft));
  await expect.poll(starts).toEqual([0, 0, 0]);
});

test('R12 l’étoile de chacune se met et s’enlève sur place ; enlevée, la recette reste là jusqu’à ce qu’on parte', async ({ page }) => {
  await openApp(page, { now, library: true, seed: mine });
  await tab(page);
  await button(page, 'Mes recettes').click();
  await button(page, 'Mettre en favori : Chili du dimanche').click();
  await expect(button(page, 'Retirer des favoris : Chili du dimanche')).toBeVisible();
  await button(page, 'Retirer des favoris : Ratatouille').click();
  await expect(button(page, 'Mettre en favori : Ratatouille')).toBeVisible();
  await button(page, 'Retirer des favoris : Saumon au four, fenouil et tomates').click();
  await button(page, 'Mettre en favori : Saumon au four, fenouil et tomates').click();
  expect(await dishes(page, 'Étoilées')).toEqual(['Saumon au four, fenouil et tomates', 'Ratatouille']);
  await button(page, 'Retour').click();
  await button(page, 'Mes recettes').click();
  expect(await dishes(page, 'Étoilées')).toEqual(['Saumon au four, fenouil et tomates']);
  await expect(button(page, 'Retirer des favoris : Chili du dimanche')).toBeVisible();
});

test('R12 vide : de quoi en ajouter une, à la main ou d’après un lien', async ({ page }) => {
  await openApp(page, { now, library: true });
  await tab(page);
  await button(page, 'Mes recettes').click();
  await expect(page.getByText(/^Rien encore\./)).toBeVisible();
  await checkScreen(page, 'recettes-miennes-vide');
  const add = () => button(page, 'Ajouter une recette').click();
  await add();
  await button(page, 'Coller un lien').click();
  await expect(page.getByRole('heading', { name: 'Coller un lien' })).toBeVisible();
  await button(page, 'Retour').click();
  await add();
  await button(page, 'Créer à la main').click();
  await expect(button(page, 'Ajouter un aliment')).toBeVisible();
});

test('R12 sans bibliothèque ni réseau : les miennes sont là, et l’écran dit ce qui manque', async ({ page }) => {
  await openApp(page, { now, seed: mine });
  await tab(page);
  await expect(page.getByRole('main').getByRole('status')).toHaveText('Les recettes se chargent une fois, avec du réseau.');
  await button(page, 'Mes recettes').click();
  expect(await dishes(page, 'Les miennes')).toHaveLength(3);
  await expect(section(page, 'Étoilées')).toHaveCount(0);
  await expect(page.getByText('Tes étoilées de la bibliothèque reviendront avec du réseau.')).toBeVisible();
  await button(page, 'Retirer des favoris : Moussaka, moins de viande').click();
  await expect(button(page, 'Mettre en favori : Moussaka, moins de viande')).toBeVisible();
});
