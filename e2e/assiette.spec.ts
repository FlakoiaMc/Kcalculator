import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/core/day.ts';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';
import { mockPictures } from './maquette.ts';
import { eatWeek, living, NO_FISH, WEEKS } from './semaines.ts';

/** « Assiette », la première vue d'Analyse (S16, S18 à S21), et l'écran des repères (S22, S23), de la base à l'écran. */
const TODAY = '2026-12-25';
const now = `${TODAY}T12:00`;
const ago = (n: number) => addDays(TODAY, -n);
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const main = (page: Page) => page.getByRole('main');
const style = (page: Page) => page.getByRole('region', { name: 'Ton style' });
const marker = (page: Page, name: string | RegExp) => page.getByRole('img', { name, exact: true });
const open = async (page: Page, seed: (db: Db) => Promise<void>, library = false) => {
  await openApp(page, { now, seed, library });
  if (library) {
    // L'onglet Recettes la télécharge ; les pistes lisent ce qui est déjà là.
    await page.getByRole('navigation').getByRole('button', { name: 'Recettes' }).click();
    await expect.poll(() => page.evaluate(async () => (await (await caches.open('kcal-recettes')).keys()).length)).toBe(26);
  }
  await page.getByRole('navigation').getByRole('button', { name: 'Analyse' }).click();
  await expect(style(page)).toBeVisible();
};
const openMarkers = async (page: Page) => {
  await button(page, /repères? sur 9 Voir les repères$/).click();
  await expect(page.getByRole('heading', { level: 1, name: /^Repères de/ })).toBeVisible();
};

for (const [week, title, reached] of [
  ['mediterranean', 'Méditerranéen, côté poisson', '7 repères'],
  ['vegetarian', 'Végétarien, riche', '2 repères'],
  ['pescetarian', 'Pescétarien', '3 repères'],
  ['flexitarian', 'Flexitarien, léger', '4 repères'],
  ['meaty', 'Carné, riche', '0 repère'],
] as const) {
  test(`S21 S22 semaine type : « ${title} », ${reached} sur 9`, async ({ page }) => {
    await open(page, living(WEEKS[week], TODAY));
    await expect(style(page).getByRole('heading')).toHaveAccessibleName(title);
    await expect(button(page, `${reached} sur 9 Voir les repères`)).toBeVisible();
    await expect(style(page).getByText(`${WEEKS[week].length} jours comptés sur 7`)).toBeVisible();
    await expect(style(page).locator('img'), 'S16 aucun repas n’a de photo').toHaveCount(0);
    const shares = await main(page).getByRole('listitem').filter({ hasText: /^\d+\s*% (Végétal|Poisson|Volaille|Laitages|Œufs|Viande rouge)$/ }).allInnerTexts();
    expect(shares).toHaveLength(6);
    expect(shares.reduce((sum, text) => sum + parseInt(text), 0), 'S19 les six parts font 100').toBe(100);
    await checkScreen(page, `assiette-${week}`);
  });
}

test('S20 trois curseurs : un point plein, un creux pour la période d’avant, et leur phrase', async ({ page }) => {
  await open(page, living(WEEKS.mediterranean, TODAY, (db) => eatWeek(db, WEEKS.vegetarian, TODAY, 7)));
  const [fish, plant, rich] = ['Poisson', 'Végétal', 'Léger'].map((left) => main(page).getByRole('listitem').filter({ has: page.getByText(left, { exact: true }) }).filter({ has: page.locator('[class*=track]') })) as [ReturnType<Page['locator']>, ReturnType<Page['locator']>, ReturnType<Page['locator']>];
  await expect(fish).toHaveText(/^Poisson ViandePoisson 4 fois, viande 3 fois$/);
  await expect(plant).toHaveText(/41\s%\sde protéines végétales, 27 de moins$/);
  await expect(rich).toHaveText(/1,3 kcal par gramme, 1.\d{3} par jour$/);
  for (const cursor of [fish, plant, rich]) await expect(cursor.locator('[class*=here], [class*=past]')).toHaveCount(2);
  await checkScreen(page, 'assiette-curseurs');
});

test('S20 rien de mesurable : « ? », sans point', async ({ page }) => {
  await open(page, async (db) => {
    // Que des bonbons, comptés à la pièce : ni poids, ni protéines de famille connue.
    const sweet = await createFood(db, { name: 'Bonbon', family: 'sweet', basis: 'piece', unit: null, kcal: 20, protein: 1, carbs: 4, fat: 0, fiber: null, sugars: null, salt: null });
    for (let n = 1; n <= 7; n++) await addFood(db, await createEntry(db, { day: ago(n), time: '12:30' }), sweet, { quantity: 9, unit_label: 'bonbon', unit_amount: 1 });
  });
  await expect(main(page).getByText(/^\?\s%\sde protéines végétales$/)).toBeVisible();
  await expect(main(page).getByText('? kcal par gramme, 180 par jour')).toBeVisible();
  await expect(page.locator('[class*=here]'), 'seul « Ni poisson, ni viande » a son point, au milieu').toHaveCount(1);
  await expect(main(page).getByText('Rien de noté ne dit d\'où elles viennent.')).toBeVisible();
  await expect(style(page).getByRole('heading')).toHaveText('Varié');
  await checkScreen(page, 'assiette-inconnu');
});

test('S18 pas assez de jours : ce qui manque se dit, sans style ni repères ; calories et macros restent', async ({ page }) => {
  await open(page, living(WEEKS.mediterranean.slice(0, 2), TODAY));
  await expect(style(page).getByRole('heading', { name: 'Encore 2 jours complets pour voir ton style.' })).toBeVisible();
  await expect(style(page).getByText('2 jours comptés sur 7')).toBeVisible();
  await expect(button(page, /Voir les repères/)).toHaveCount(0);
  await expect(main(page).getByText("D'où viennent tes protéines")).toHaveCount(0);
  await expect(main(page).getByRole('heading', { name: 'Calories par jour' })).toBeVisible();
  await checkScreen(page, 'assiette-incomplete');
});

test('S18 trop de plats pas détaillés : la part se dit, « Voir ces repas » les ouvre, le plus lourd d’abord', async ({ page }) => {
  const week = [...WEEKS.flexitarian.slice(0, 4), 'baguette 60 | pizza 400 | pizza 250, salade 50', 'baguette 60 | pizza 420 |', 'baguette 60 | pizza 380 | pizza 300'];
  await open(page, living(week, TODAY));
  await expect(style(page).getByRole('heading', { name: /^\d\d\s% de tes calories viennent de plats pas détaillés\.$/ })).toBeVisible();
  await expect(button(page, /Voir les repères/)).toHaveCount(0);
  await checkScreen(page, 'assiette-vague');
  await button(page, 'Voir ces repas').click();
  const sheet = page.getByRole('dialog', { name: 'Repas pas détaillés' });
  await expect(sheet.getByRole('listitem')).toHaveText([/23.déc\. à 12:30$/, /22.déc\. à 12:30$/, /24.déc\. à 12:30$/, /24.déc\. à 19:30$/, /22.déc\. à 19:30$/]);
  await checkScreen(page, 'assiette-vague-repas');
  await sheet.getByRole('button', { name: /23.déc\. à 12:30$/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Ma part' })).toHaveValue('420');
});

test('S16 une seule période pour toute la vue, écrite en dates ; les repères la suivent', async ({ page }) => {
  await open(page, living(WEEKS.mediterranean, TODAY, async (db) => {
    for (const weeks of [1, 2]) await eatWeek(db, WEEKS.mediterranean, TODAY, 7 * weeks);
  }));
  const period = button(page, /^Période/);
  await expect(period).toHaveText('18 au 24 décembre');
  await expect(page.getByRole('radiogroup', { name: /calories/i })).toHaveCount(0);
  await period.click();
  const choices = page.getByRole('dialog', { name: 'Période' }).getByRole('button', { name: /derniers jours$/ });
  await expect(choices).toHaveText(['7 derniers jours', '30 derniers jours', '90 derniers jours']);
  await checkScreen(page, 'assiette-periode');
  await choices.nth(1).click();
  await expect(period).toHaveText('25 novembre au 24 décembre');
  await expect(style(page).getByText('21 jours comptés sur 30')).toBeVisible();
  await expect(page.getByRole('table', { name: /^Mangé et budget/ }).getByRole('row')).toHaveCount(31);
  await openMarkers(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Repères des 30\sjours$/);
  await expect(marker(page, 'Légumes secs, 1 par semaine, repère 2')).toBeVisible();
  await button(page, 'Retour').click();
  await expect(period, 'au retour, la même période').toHaveText('25 novembre au 24 décembre');
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
  await page.getByRole('radio', { name: 'Assiette' }).check({ force: true });
  await expect(period).toHaveText('25 novembre au 24 décembre');
});

test('S22 les neuf repères : atteints d’abord, une coche et rien à toucher ; VoiceOver dit chaque valeur', async ({ page }) => {
  await open(page, living(WEEKS.mediterranean, TODAY));
  await openMarkers(page);
  const list = page.getByRole('list', { name: 'Repères' });
  await expect(list.getByRole('img')).toHaveCount(9);
  const said = await list.getByRole('img').evaluateAll((all) => all.map((one) => one.getAttribute('aria-label')!.replace(/\s/g, ' ')));
  expect(said).toEqual([
    ...['Légumes, 4,3 par jour, repère atteint', 'Céréales complètes, 3,2 par jour, repère atteint', 'Fruits à coque, 3 poignées, repère atteint'],
    ...['Poisson, 4 fois, repère atteint', "Huile d'olive, 70 % des graisses, repère atteint", 'Viande rouge, 100 g, repère atteint'],
    ...['Charcuterie, 40 g, repère atteint', 'Fruits, 1,6 par jour, repère 2', 'Légumes secs, 1 fois, repère 2'],
  ]);
  await expect(list.locator('[class*=reached]')).toHaveCount(7);
  await expect(list.locator('[class*=missed]')).toHaveCount(2);
  await expect(list.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Analyse' }), 'les onglets restent').toBeVisible();
  await checkScreen(page, 'reperes');
});

test('S23 deux pistes, chacune avec sa recette : un tiers du budget au plus ; la toucher ouvre sa fiche', async ({ page }) => {
  await open(page, living(WEEKS.mediterranean, TODAY), true);
  await openMarkers(page);
  await expect(page.getByRole('heading', { name: 'Deux pistes pour la suite' })).toBeVisible();
  const legumes = button(page, /^Légumes secs\s: \+\s1 repas .+, \d+\skcal$/);
  await expect(legumes).toBeVisible();
  const fruits = button(page, /^Fruits\s: \+\s1 par jour .+, \d+\skcal$/);
  await expect(fruits).toBeVisible();
  for (const way of [legumes, fruits]) expect(Number((await way.innerText()).match(/(\d+)\skcal$/)![1])).toBeLessThanOrEqual(1961 / 3);
  await checkScreen(page, 'reperes-pistes');
  await legumes.click();
  await expect(page.getByRole('heading', { name: 'Deux pistes pour la suite' })).toHaveCount(0);
  await page.goBack();
  await expect(legumes).toBeVisible();
});

const strict = (db: Db) => writeState(db, 'fodmap.strict', true);

test('S23 « Low FODMAP strict » : une recette qui l’est ; une seule piste se dit au singulier', async ({ page }) => {
  await open(page, living(NO_FISH, TODAY, strict), true);
  await openMarkers(page);
  await expect(page.getByRole('heading', { name: 'Une piste pour la suite' })).toBeVisible();
  await expect(button(page, /^Poisson\s: \+\s2 repas Saumon teriyaki au sésame, 572\skcal$/)).toBeVisible();
});

test('S23 « Low FODMAP strict », sans recette qui le soit : un aliment qui l’est', async ({ page }) => {
  await open(page, living(WEEKS.mediterranean, TODAY, strict), true);
  await openMarkers(page);
  // Sans « strict », la même semaine propose des lentilles à l'ail et un crumble.
  await expect(button(page, /^Légumes secs\s: \+\s1 repas Pois chiches en boîte, rincés, 40\sg$/)).toBeVisible();
  await expect(button(page, /^Fruits\s: \+\s1 par jour Orange, 80\sg$/)).toBeVisible();
  await checkScreen(page, 'reperes-strict');
});

test('S23 sans bibliothèque, un aliment ; le toucher cherche ses recettes', async ({ page }) => {
  await open(page, living(NO_FISH, TODAY));
  await openMarkers(page);
  const fish = button(page, /^Poisson\s: \+\s2 repas Sardines, 50\sg$/);
  await expect(fish).toBeVisible();
  await checkScreen(page, 'reperes-aliment');
  await fish.click();
  await expect(page.getByRole('region', { name: 'Recettes' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Recettes' }), 'dans leur onglet').toHaveAttribute('aria-current', 'page');
});

test('S16 l’assiette d’un repas de la période, son dernier avec une photo, ne couvre aucun mot', async ({ page }) => {
  await mockPictures(page);
  await open(page, living(WEEKS.mediterranean, TODAY, async (db) => {
    await db.run("UPDATE entry SET from_recipe = 'mealdb:53067' WHERE id = (SELECT id FROM entry WHERE day = ? ORDER BY time LIMIT 1 OFFSET 1)", [ago(3)]);
  }), true);
  await expect(style(page).locator('img')).toHaveCount(1);
  await checkScreen(page, 'assiette-photo');
  for (const [width, text] of [[390, 100], [375, 100], [320, 100], [390, 115], [375, 130]] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate((percent) => (document.documentElement.style.fontSize = `${(17 * percent) / 100}px`), text);
    expect(await style(page).evaluate(wordsOnPlate), `${width} px, texte à ${text} %`).toEqual([]);
    await page.screenshot({ path: `.captures/assiette-photo-${width}-${text}.png`, clip: { x: 0, y: 0, width, height: 340 } });
  }
});

/** Les mots de la grande carte que l'assiette recouvre, elle qui est ronde. La période a son propre fond. */
function wordsOnPlate(card: Element): string[] {
  const { left, top, width } = card.querySelector('img')!.getBoundingClientRect();
  const [x, y, radius] = [left + width / 2, top + width / 2, width / 2];
  const covered = [...card.querySelectorAll('h2 > span, p')].filter((words) => {
    const range = document.createRange();
    range.selectNodeContents(words);
    // Le point de ce mot le plus proche du centre.
    return [...range.getClientRects()].some((box) => {
      const [nearX, nearY] = [Math.min(Math.max(x, box.left), box.right), Math.min(Math.max(y, box.top), box.bottom)];
      return Math.hypot(nearX - x, nearY - y) < radius;
    });
  });
  return covered.map((words) => words.textContent!);
}
