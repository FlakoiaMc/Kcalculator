import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const SETUPS = [
  ['Entretien', 2450, 140, 324, 66],
  ['Mes cibles', 1961, 140, 213, 61],
  ['Été, sec', 2100, 150, 238, 61],
] as const;

/** Trois setups, « Mes cibles » actif depuis hier, et l'écran Setups ouvert par-dessus Cibles. */
const seed = (setups: typeof SETUPS | []) => async (db: Db) => {
  for (const values of setups)
    await db.run('INSERT INTO setup (name, kcal, protein, carbs, fat) VALUES (?, ?, ?, ?, ?)', [...values]);
  await db.run(
    `INSERT INTO target_period (from_day, setup_id, setup_name, kcal, protein, carbs, fat)
     SELECT ?, id, name, kcal, protein, carbs, fat FROM setup WHERE name = 'Mes cibles'`,
    [YESTERDAY],
  );
  const layers = ['targets', 'setups'].map((name, i) => ({ id: i + 1, kind: 'screen', screen: { name } }));
  await writeState(db, 'draft.setup', { value: null, layers, day: TODAY, leftOn: TODAY });
};
const open = async (page: Page, setups: typeof SETUPS | [] = SETUPS) => {
  await openApp(page, { now: `${TODAY}T12:30`, seed: seed(setups) });
  await expect(page.getByRole('list', { name: 'Objectifs' })).toBeVisible();
};
const rows = (page: Page) => page.getByRole('list', { name: 'Setups' }).getByRole('listitem');
const more = async (page: Page, name: string, action: string) => {
  await page.getByRole('button', { name: `Plus : ${name}`, exact: true }).click();
  await page.getByRole('button', { name: action, exact: true }).click();
};

test('C7 l’actif en tête, chacun ses quatre nombres ; la recherche ignore accents et casse', async ({ page }) => {
  await open(page);
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first()).toContainText(/Mes cibles\s*Actif\s*1\s961\s*kcal par jour\s*Protéines 140\sg\s*Glucides 213\sg\s*Lipides 61\sg/);
  await expect(page.getByRole('list', { name: 'Objectifs' }).getByRole('listitem')).toHaveCount(6);
  await checkScreen(page, 'setups-liste');
  const search = page.getByRole('searchbox', { name: 'Chercher un setup' });
  await search.fill('SEC ete');
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText('Été, sec');
  await search.fill('quinoa');
  await expect(page.getByText('Rien pour “quinoa”.')).toBeVisible();
});

test('C8 toucher un setup l’active : il passe en tête, et Cibles prend ses nombres', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /^Entretien, 2/ }).click();
  await expect(rows(page).first()).toContainText(/Entretien\s*Actif/);
  await expect(page.getByText('Actif', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page.getByRole('button', { name: /^Setup\s+Entretien$/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Calories' })).toHaveValue(/^2\s450$/);
});

test('C8 une saisie en cours dans Cibles ne passe pas dans le setup qu’on active', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Retour' }).click();
  const kcal = page.getByRole('textbox', { name: 'Calories' });
  await kcal.fill('1800');
  await page.getByRole('button', { name: /^Setup/ }).click();
  await page.getByRole('button', { name: /^Entretien, 2/ }).click();
  await expect(rows(page).first()).toContainText('Entretien');
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(kcal).toHaveValue(/^2\s450$/);
});

test('C20 le sport se règle dans la carte active, et dans ⋯ pour les autres', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('switch', { name: 'Ma cible contient déjà mon sport' })).toHaveCount(1);
  await more(page, 'Entretien', 'Ajouter chaque séance à ma cible');
  // Le menu porte le réglage d'à l'ouverture : rouvert avant que la base ait répondu, il montre encore l'ancien.
  // Un menu est ouvert quand il commence : Échap ferme le menu, pas l'écran.
  const offers = (action: string) =>
    expect(async () => {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await page.getByRole('button', { name: 'Plus : Entretien', exact: true }).click({ timeout: 1000 });
      await expect(page.getByRole('button', { name: action, exact: true })).toBeVisible({ timeout: 1000 });
    }).toPass();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Plus : Entretien', exact: true }).click();
  await offers('Ma cible contient déjà mon sport');
  await page.getByRole('button', { name: 'Ma cible contient déjà mon sport', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Plus : Entretien', exact: true }).click();
  await offers('Ajouter chaque séance à ma cible');
});

test('C7 dupliquer, puis supprimer après confirmation ; l’actif dit pourquoi il ne se supprime pas', async ({ page }) => {
  await open(page);
  await more(page, 'Entretien', 'Dupliquer');
  await expect(rows(page)).toHaveCount(4);
  await more(page, 'Entretien', 'Supprimer');
  await expect(page.getByText('Les jours passés gardent leur cible.')).toBeVisible();
  await checkScreen(page, 'setups-supprimer');
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(rows(page)).toHaveCount(3);
  await expect(rows(page).first()).toContainText('Active un autre setup pour supprimer celui-ci.');
  await page.getByRole('button', { name: 'Plus : Mes cibles' }).click();
  await expect(page.getByRole('button', { name: 'Renommer' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Supprimer', exact: true })).toHaveCount(0);
});

test('C7 renommer : le champ prend le clavier, un nom pris se dit, un nom libre s’enregistre', async ({ page }) => {
  await open(page);
  await more(page, 'Entretien', 'Renommer');
  const name = page.getByRole('textbox', { name: 'Nom' });
  await expect(name).toBeFocused();
  await name.fill('ete, SEC');
  await page.getByRole('button', { name: 'Renommer' }).click();
  await expect(page.getByText('Ce nom est déjà pris.')).toBeVisible();
  await checkScreen(page, 'setups-renommer');
  await name.fill('Hiver');
  await expect(page.getByText('Ce nom est déjà pris.')).toHaveCount(0);
  await page.getByRole('button', { name: 'Renommer' }).click();
  await expect(name).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Hiver, 2/ })).toBeVisible();
});

test('C9 sans setup, les six objectifs mènent à l’estimation', async ({ page }) => {
  await open(page, []);
  await expect(page.getByText('Aucun setup.')).toBeVisible();
  await checkScreen(page, 'setups-vide');
  await page.getByRole('button', { name: /^Maintien/ }).click();
  await expect(page.getByRole('heading', { name: 'Estimation' })).toBeVisible();
});
