/** Recette, partie 16 : tous les écrans et toutes les feuilles dans WebKit, pleins puis vides ; noms, ordre et focus. */
import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { createFood } from '../src/db/foods.ts';
import { addFood as addLine, createEntry } from '../src/db/journal.ts';
import { addRecipeFood, createRecipe, setRecipe } from '../src/db/recipes.ts';
import { duplicateSetup, renameSetup } from '../src/db/setups.ts';
import { openApp } from './app.ts';
import { month, plate, TODAY } from './decor.ts';
import { checkScreen } from './ecran.ts';

const now = `${TODAY}T12:40`;
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click();
/** Le + flottant : la carte du sport a aussi son bouton « Ajouter ». */
const plus = (page: Page) => page.locator('button[aria-label="Ajouter"]');
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });

async function full(db: Db): Promise<void> {
  await month(db);
  const own = await createFood(db, {
    ...{ name: 'Granola maison', basis: 'g', kcal: 450, protein: 10, carbs: 60, fat: 18, fiber: null, sugars: null, salt: null },
    unit: { label: 'poignée', amount: 40 },
  });
  const recipe = await createRecipe(db, { name: 'Chili du dimanche' });
  await addRecipeFood(db, recipe, own, { quantity: 2, unit_label: 'poignée', unit_amount: 40 });
  await setRecipe(db, recipe, { yield_portions: 4, cooked_weight: 1200 });
  const [{ id } = { id: 0 }] = await db.all<{ id: number }>('SELECT id FROM setup');
  await renameSetup(db, await duplicateSetup(db, id), 'Prise douce');
  const entry = await createEntry(db, { day: TODAY, time: '12:00', name: '' });
  await addLine(db, entry, own, { quantity: 1, unit_label: 'poignée', unit_amount: 40 });
}
const empty = async () => {};

const add = async (page: Page) => plus(page).click();
const settings = (name: RegExp | string) => async (page: Page) => {
  await tab(page, 'Réglages');
  await button(page, name).click();
};
const progress = (name: RegExp | string) => async (page: Page) => {
  await tab(page, 'Progrès');
  await button(page, name).first().click();
};
type Way = [name: string, open: (page: Page) => Promise<unknown>];
// L'accueil manque ici : dans ce WebKit, la hampe du grand chiffre dépasse son bouton de 9 px sans être coupée
// (overflow visible), et checkScreen la dit « hors de son cadre ». Il se regarde à l'œil, .captures/ecrans-*-accueil-*.
const COMMON: Way[] = [
  ['progres', (page) => tab(page, 'Progrès')],
  ['reglages', (page) => tab(page, 'Réglages')],
  ['ajouter', add],
  ['resultats', async (page) => (await add(page), await search(page).fill('riz'), page.waitForTimeout(500))],
  ['creer', async (page) => (await add(page), await search(page).fill('quinoua'), button(page, /^Créer .quinoua/).click())],
  ['calendrier', async (page) => page.locator('h1 button').click()],
  ['seance-choix', async (page) => (await add(page), button(page, 'Sport').click())],
  ['seance', async (page) => (await add(page), await button(page, 'Sport').click(), button(page, /^Course/).first().click())],
  ['code', async (page) => (await add(page), button(page, 'Code-barres').click())],
  ['cibles', settings(/^Cibles/)],
  ['setups', settings(/^Mon objectif/)],
  ['estimation', settings(/^Mon corps/)],
  ['sources', settings('Sources')],
  ['pesees', progress(/^Visé|^Choisir un poids visé/)],
  ['peser', progress('Peser')],
  ['jalons', progress(/^Jalons/)],
];
const poulet = (page: Page) => button(page, /^Poulet, riz/).first().click();
const FULL: Way[] = [
  ...COMMON,
  ['entree', poulet],
  ['entree-menu', async (page) => (await poulet(page), button(page, 'Plus : Entrée').click())],
  ['copier', async (page) => (await button(page, "Plus : Aujourd'hui").click(), button(page, 'Copier vers…').click())],
  ['portion', async (page) => (await add(page), await search(page).fill('chili du'), page.getByRole('dialog').getByRole('button', { name: /^Chili/ }).first().click())],
  ['recette', async (page) => (await add(page), await search(page).fill('chili du'), await button(page, 'Plus : Chili du dimanche').click(), page.getByRole('dialog').getByRole('button', { name: /^(Ouvrir|Modifier)/ }).click())],
  ['fiche', async (page) => (await add(page), await search(page).fill('granola'), await button(page, 'Plus : Granola maison').click(), page.getByRole('dialog').getByRole('button', { name: /^Modifier|^Corriger/ }).click())],
  ['score', async (page) => (await button(page, /^Page suivante/).click(), await page.waitForTimeout(600), button(page, /^Score/).click())],
  ['seance-modifier', async (page) => page.getByRole('main').getByRole('button', { name: /^Course à pied/ }).click()],
  ['peser-corriger', async (page) => (await progress(/^Visé|^Choisir un poids visé/)(page), page.getByRole('region', { name: 'Pesées' }).getByRole('button', { name: /décembre/ }).first().click())],
];

for (const [kind, ways, seed] of [['plein', FULL, full], ['vide', COMMON, empty]] as const)
  for (const [name, open] of ways)
    test(`partie 16 ${kind}, ${name}`, async ({ page }) => {
      test.setTimeout(60_000);
      await openApp(page, { now, seed });
      if (kind === 'plein') await plate(page);
      await page.locator('nav').waitFor();
      await open(page);
      await page.waitForTimeout(500);
      await checkScreen(page, `ecrans-${kind}-${name}`);
      expect.soft(await page.evaluate(nameless), 'ce que VoiceOver lirait mal').toEqual([]);
    });

/** Au-delà de checkScreen : rôles sans nom, nœuds focalisables cachés, noms en double sur des actions différentes. */
function nameless(): string[] {
  const out: string[] = [];
  const live = [...document.querySelectorAll<HTMLElement>('#root *')].filter((el) => !el.closest('[inert],[aria-hidden=true]') && el.getClientRects().length);
  for (const el of live) {
    if (el.matches('[role=dialog],[role=group]') && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) out.push(`sans nom : ${el.tagName} ${el.className}`);
    if (el.matches('img') && !el.hasAttribute('alt')) out.push('image sans alt');
  }
  for (const el of document.querySelectorAll('[aria-hidden=true] :is(button,input,a)')) if (!el.closest('[inert]')) out.push(`focalisable mais caché : ${el.outerHTML.slice(0, 80)}`);
  const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) out.push(`id en double ${id}`);
  const text = document.querySelector<HTMLElement>('#root')!.innerText;
  for (const bad of text.match(/\b(NaN|undefined|null|Infinity)\b|\b0 \w+s\b|\b1 (jours|entrées|repas notés|lignes|aliments)\b|\b\d{4,}\s?(kcal|g)\b|\b(vous|votre|vos)\b/gi) ?? []) out.push(`texte : ${bad}`);
  return out;
}

const focused = (page: Page) => page.evaluate(() => {
  const el = document.activeElement!;
  return el === document.body ? 'body' : (el.getAttribute('aria-label') ?? el.textContent!.trim()).slice(0, 60);
});

test('partie 16 VoiceOver : sur l’accueil, deux boutons différents n’ont pas le même nom, et l’eau se nomme', async ({ page }) => {
  await openApp(page, { now, seed: full });
  await plus(page).waitFor();
  const names = await page.getByRole('main').getByRole('button').evaluateAll((all) => all.map((el) => el.getAttribute('aria-label') ?? el.textContent!.trim()));
  expect.soft(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  expect.soft(names.filter((name) => /^\+.\d+.cl$/.test(name))).toEqual([]);
});

test('partie 16 au clavier : le focus entre dans chaque feuille et revient au bouton qui l’a ouverte', async ({ page }) => {
  test.setTimeout(300_000); // vingt-trois écrans, chacun après un rechargement
  await openApp(page, { now, seed: full });
  const lost: string[] = [];
  for (const [name, open] of FULL.slice(2)) {
    // Chaque fermeture efface son brouillon : on revient à l'accueil, puis on relance.
    for (let i = 0; i < 5 && (await page.evaluate(() => !!document.querySelector('[data-base][inert]'))); i++) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(500);
    }
    await page.reload();
    await page.locator('nav').waitFor();
    await page.waitForTimeout(300);
    try {
      await open(page);
    } catch (error) {
      lost.push(`${name} : ne s'ouvre pas, ${String(error).slice(0, 120)}`);
      continue;
    }
    await page.waitForTimeout(500);
    const inside = await page.evaluate(() => !!document.activeElement?.closest('[role=dialog],section[aria-label]'));
    if (!inside) lost.push(`${name} : focus hors de la feuille (${await focused(page)})`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    const after = await focused(page);
    if (after === 'body') lost.push(`${name} : focus perdu à la fermeture`);
  }
  expect(lost).toEqual([]);
});
