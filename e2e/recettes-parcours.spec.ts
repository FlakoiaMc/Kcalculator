/** Le parcours entier des recettes, d'une traite, comme on le fait : de l'accueil à l'onglet, à une fiche, à l'accueil (étapes 14 à 16). */
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { setStar } from '../src/db/dishes.ts';
import { saveTargets } from '../src/db/targets.ts';
import { addFood, capture, openApp } from './app.ts';
import { photoOf } from './bibliotheque.ts';
import { fakeClaude } from './claude.ts';
import { checkScreen } from './ecran.ts';

const now = '2026-12-25T19:10';
const targets = (db: Db) => saveTargets(db, { kcal: 1961, protein: 150, carbs: 192, fat: 66 }, '2026-12-01');
const PLATE = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='; // un pixel

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, ...(typeof name === 'string' && { exact: true }) });
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name }).click();
const evening = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: 'Soir', exact: true }) });
const meal = (page: Page, name: string) => evening(page).getByRole('button', { name: new RegExp(`^${name}, \\d\\d:\\d\\d, `) });
/** Le nombre d'un texte : « 1 498 kcal » fait 1498. */
const numberIn = (text: string) => Number(text.replace(/[^\d]/g, ''));
const remaining = async (page: Page) => numberIn((await page.locator('main button', { hasText: 'kcal restantes' }).first().innerText()).split('\n')[0]!);
/** « Il te restera 1 498 kcal », puis « Ajouter au soir » : l'accueil, où il reste bien ce nombre. */
async function addTonight(page: Page, name: string): Promise<void> {
  await expect(page.getByRole('region', { name })).toBeVisible();
  const left = numberIn(await page.getByText(/^Il te restera/).innerText());
  await button(page, 'Ajouter au soir').click();
  await expect(meal(page, name)).toBeVisible();
  await expect.poll(() => remaining(page)).toBe(left);
}
/** Les aliments du repas, relus sur sa fiche. */
async function foodsOf(page: Page, name: string): Promise<string> {
  await meal(page, name).click();
  const sheet = page.getByRole('region').filter({ has: button(page, 'Ajouter un aliment') });
  await expect(sheet).toBeVisible();
  const text = await sheet.innerText();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  return text;
}

test('R4 R7 R11 R17 F6 J27 J34 une envie, puis « Low FODMAP strict », puis le frigo : trois recettes notées au soir, avec leurs aliments', async ({ page }) => {
  test.slow(); // un seul lancement, mais tout le chemin
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openApp(page, { now, library: true, seed: targets });
  await page.route('https://www.themealdb.com/images/media/meals/**', (route) =>
    route.fulfill({ body: Buffer.from(PLATE, 'base64'), contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }),
  );

  await test.step('une envie, une recette', async () => {
    await expect(evening(page).getByText('Rien noté')).toBeVisible();
    await tab(page, 'Recettes');
    await page.getByRole('main').getByRole('button', { name: 'Poisson', exact: true }).click();
    await button(page, /^Saumon au four, fenouil et tomates, 410 kilocalories/).click();
    await addTonight(page, 'Saumon au four, fenouil et tomates');
    await expect(meal(page, 'Saumon au four, fenouil et tomates')).toHaveAccessibleName(/410 kilocalories$/);
    await expect(meal(page, 'Saumon au four, fenouil et tomates').locator('img')).toHaveAttribute('src', new RegExp(`#${photoOf('52959')}`));
    const foods = await foodsOf(page, 'Saumon au four, fenouil et tomates');
    for (const food of ['Saumon', 'Fenouil', 'Tomate', "Huile d'olive", 'Citron', 'Aneth']) expect(foods).toContain(food);
  });

  await test.step('« Low FODMAP strict », une version adaptée', async () => {
    await tab(page, 'Recettes');
    await page.getByRole('main').getByRole('button', { name: 'Filtres', exact: true }).click(); // l'envie s'est oubliée
    await page.getByRole('switch', { name: 'Low FODMAP strict' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Voir \d+ recettes$/ }).click();
    await expect(page.getByRole('heading', { name: 'En changeant 1 à 3 choses' })).toBeVisible();
    await button(page, /^Salade grecque au quinoa et poulet, .*Low FODMAP adaptée.*Sans ail$/).click();
    await expect(page.getByRole('switch', { name: 'Version low FODMAP, 1 changement' })).toBeChecked();
    await addTonight(page, 'Salade grecque au quinoa et poulet');
    const foods = await foodsOf(page, 'Salade grecque au quinoa et poulet');
    expect(foods).toContain('Quinoa');
    expect(foods).not.toMatch(/\bail\b/i);
  });

  await test.step('le frigo composé à la main, une recette faisable', async () => {
    await tab(page, 'Recettes');
    await button(page, /^Scanner mon frigo/).click();
    await expect(page.getByText('Sans Claude, compose ta liste.')).toBeVisible();
    await button(page, 'Ajouter un aliment').click();
    const field = page.getByLabel('Chercher un aliment');
    for (const name of ['oeuf', 'beurre', 'ciboulette']) {
      await field.fill(name);
      await page.getByRole('list').getByRole('button', { name: new RegExp(`^${name}`, 'i') }).first().click();
      await expect(field).toHaveValue('');
    }
    await button(page, 'Fermer la recherche').click();
    await button(page, 'Voir les recettes possibles').click();
    await expect(page.getByRole('heading', { name: 'Tout est là' })).toBeVisible();
    await button(page, /^Omelette aux fines herbes, .*Low FODMAP/).click(); // le strict vaut aussi pour le frigo (F7)
    await addTonight(page, 'Omelette aux fines herbes');
    await expect(evening(page).getByRole('listitem')).toHaveCount(3);
    expect(await foodsOf(page, 'Omelette aux fines herbes')).toMatch(/Œuf|Oeuf/);
  });
});

/** Une page inventée, telle que Claude la lit : 300 g de riz cru, 20 g de beurre, pour deux. */
const PAGE = {
  ...{ statut: 'ok', message: '', titre: 'Riz au beurre', portions: 2, portions_estimees: false, minutes: 25 },
  ingredients: [
    { nom: 'riz blanc', termes: [], etat: 'sec', quantite: '300 g', grammes: 300 },
    { nom: 'beurre doux', termes: [], etat: 'inconnu', quantite: '20 g', grammes: 20 },
  ],
};

test('R13 R11 un lien collé depuis « Mes recettes » : sa fiche s’ouvre aussitôt rangée, renvoie à la page, et se note', async ({ page }) => {
  await fakeClaude(page, ({ usage, text }) =>
    usage === 'choix' ? { choix: [...text.matchAll(/^Ligne (\d+)\./gm)].map(([, ligne]) => ({ ligne: Number(ligne), candidat: 1 })) } : PAGE,
  );
  await openApp(page, { now, library: true, seed: targets });
  await tab(page, 'Recettes');
  await button(page, 'Mes recettes').click();
  await button(page, 'Ajouter une recette').click();
  await button(page, 'Coller un lien').click();
  await page.getByRole('textbox', { name: 'Adresse de la recette' }).fill('exemple.fr/riz');
  await button(page, 'Lire la page').click();
  await expect(page.getByRole('textbox', { name: 'Nom', exact: true })).toHaveValue('Riz au beurre');
  await page.evaluate(() => {
    const look = () => document.body.textContent!.includes("n'est plus là") && document.body.setAttribute('data-vide', '');
    new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
  await button(page, 'Enregistrer').click();
  const sheet = page.getByRole('region', { name: 'Riz au beurre' });
  await expect(sheet.getByRole('link', { name: 'exemple.fr' })).toHaveAttribute('href', 'https://exemple.fr/riz');
  await expect(page.locator('body'), 'jamais « Cette recette n’est plus là. », même un instant').not.toHaveAttribute('data-vide');
  await sheet.getByRole('radio', { name: 'Étapes' }).check();
  await expect(sheet.getByRole('link', { name: 'Voir les étapes sur exemple.fr' })).toBeVisible();
  await addTonight(page, 'Riz au beurre');
  await tab(page, 'Recettes');
  await button(page, 'Mes recettes').click();
  await expect(button(page, /^Riz au beurre, \d+ kilocalories, 25 minutes/)).toBeVisible();
});

test('R12 R4 une étoilée de la bibliothèque est dans « Favoris » : son + en note une part, ou la verse dans l’entrée en cours', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // la feuille ne glisse plus quand on la vise
  await openApp(page, {
    ...{ now, library: true },
    seed: async (db) => {
      await setStar(db, 'mealdb:52959', true);
    },
  });
  await tab(page, 'Recettes');
  await expect(page.getByRole('heading', { name: 'Selon ton envie' })).toBeVisible(); // la bibliothèque est arrivée
  await tab(page, 'Accueil');
  const sheet = page.getByRole('dialog', { name: 'Ajouter' });
  const favorites = sheet.getByRole('listitem').filter({ hasText: 'Saumon au four, fenouil et tomates' });
  const open = async () => {
    await page.getByRole('main').locator('> button[aria-label=Ajouter]').click();
    await sheet.getByRole('radio', { name: 'Favoris' }).check();
    await expect(favorites).toHaveText(/1 part, \d+.g 410.kcal/);
  };
  await open();
  await capture(page, 'recettes-favoris');
  await button(page, 'Ajouter Saumon au four, fenouil et tomates').click();
  await expect(sheet.getByRole('button', { name: /^6 aliments · 410.kcal$/ })).toBeVisible();
  await button(page, 'Terminé').click();
  await expect(meal(page, 'Saumon au four, fenouil et tomates')).toHaveAccessibleName(/410 kilocalories$/);

  await addFood(page, 'oeuf', 'Oeuf cru');
  await page.clock.runFor(1000); // un second toucher aussitôt ne compterait pas (J5)
  await sheet.getByRole('radio', { name: 'Favoris' }).check();
  await button(page, 'Ajouter Saumon au four, fenouil et tomates').click();
  await expect(sheet.getByRole('button', { name: /^7 aliments · / })).toBeVisible();
  await button(page, 'Plus : Saumon au four, fenouil et tomates').click();
  await button(page, 'Retirer des favoris').click();
  await expect(favorites).toHaveCount(0);
});

test('J34 R22 le soir vide propose « Recettes sous 1 961 kcal » : les plats du soir, au reste du jour', async ({ page }) => {
  await openApp(page, { now, library: true, seed: targets });
  const under = evening(page).getByRole('button', { name: /^Recettes sous 1\s961\skcal$/ });
  await under.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('main [data-scroll]')!.scrollTo(0, 1e6));
  await checkScreen(page, 'recettes-accueil');
  await under.click();
  await expect(page.getByRole('list', { name: 'Filtres en cours' }).getByRole('button')).toHaveText(['1\u202f961\u00a0kcal au plus', 'Plat, soupe, salade…']);
  await expect(button(page, /^Moussaka, 463 kilocalories/)).toBeVisible();
  await expect(button(page, /^Pancakes/)).toHaveCount(0);
  await tab(page, 'Accueil');
  await expect(evening(page).getByText('Rien noté')).toBeVisible();
});

test('J34 R22 sans cible, le bouton dit « Recettes », et le matin mène aux petits-déjeuners', async ({ page }) => {
  await openApp(page, { now: '2026-12-25T08:10', library: true });
  await page.getByRole('main').getByRole('button', { name: 'Recettes', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Filtres en cours' }).getByRole('button')).toHaveText(['Petit-déjeuner']);
  await expect(button(page, /^Pancakes à la banane/)).toBeVisible();
  await expect(button(page, /^Moussaka/)).toHaveCount(0);
});
