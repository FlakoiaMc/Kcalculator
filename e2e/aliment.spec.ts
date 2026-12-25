import { expect, test, type Page } from '@playwright/test';
import { createFood } from '../src/db/foods.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

/** La fiche d'un aliment personnel : créer, modifier, supprimer. */
const now = '2026-12-24T12:30';
const NOTHING = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const bread = { ...NOTHING, name: 'Pain maison', basis: 'g', kcal: 250, unit: { label: 'tranche', amount: 30 } } as const;

const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
/** Par rôle : la feuille qui s'en va n'en a plus. */
const query = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const search = async (page: Page, text: string) => {
  if (!(await query(page).isVisible())) await plus(page).click();
  await query(page).fill(text);
};

test('A12 « Créer » reprend le nom cherché, ajoute l’aliment et revient à la feuille, champ vidé', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await search(page, 'granola maison');
  await button(page, 'Créer “granola maison”').click();
  await expect(field(page, 'Nom')).toHaveValue('granola maison');
  await field(page, 'Calories').fill('450');
  await field(page, 'Mesure').fill('bol');
  await field(page, 'Vaut').fill('60');
  await button(page, 'Enregistrer').click();
  await expect(button(page, '1 aliment · 270 kcal')).toBeVisible();
  await expect(query(page)).toHaveValue('');
  await search(page, 'granola');
  await expect(page.getByRole('button', { name: /^granola maison 450 kcal pour 100 g 1 × bol · 60 g/ })).toBeVisible();
});

test('A12 une valeur hors bornes se dit et bloque « Enregistrer »', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await search(page, 'barre');
  await button(page, 'Créer “barre”').click();
  await expect(button(page, 'Enregistrer')).toBeEnabled();
  await field(page, 'Nom').fill('');
  await expect(button(page, 'Enregistrer')).toBeDisabled();
  await checkScreen(page, 'aliment-vide');
  await field(page, 'Nom').fill('Barre aux noix');
  await field(page, 'Calories').fill('1046');
  await field(page, 'Protéines').fill('12,5');
  await expect(page.getByText('Calories : 902 kcal au plus pour 100 g.')).toBeVisible();
  await expect(button(page, 'Enregistrer')).toBeDisabled();
  await checkScreen(page, 'aliment-erreur');
  await page.getByRole('radio', { name: '1 pièce' }).check();
  await expect(button(page, 'Enregistrer')).toBeEnabled();
});

test('A12 l’aliment créé se modifie, puis se supprime', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await createFood(db, bread)) });
  await search(page, 'pain maison');
  await button(page, 'Plus : Pain maison').click();
  await button(page, 'Modifier la fiche').click();
  await expect(field(page, 'Vaut')).toHaveValue('30');
  await field(page, 'Calories').fill('260');
  await button(page, 'Enregistrer').click();
  await expect(page.getByRole('button', { name: /^Pain maison 260 kcal/ })).toBeVisible();
  await button(page, 'Plus : Pain maison').click();
  await button(page, 'Supprimer la fiche').click();
  await expect(page.getByText('Les repas déjà notés gardent leurs valeurs.')).toBeVisible();
  await button(page, 'Supprimer').click();
  await expect(page.getByRole('button', { name: /^Pain maison/ })).toHaveCount(0);
});

test('S17 un aliment créé choisit sa famille, sans obligation ; elle se garde, se change, et aucun repas noté ne bouge', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      const line = await createEntry(db, { day: '2026-12-24', time: '12:30' });
      await addFood(db, line, await createFood(db, bread), { quantity: 100, unit_label: 'g', unit_amount: 1 });
    },
  });
  await search(page, 'granola');
  await button(page, 'Créer “granola”').click();
  await expect(field(page, 'Famille')).toHaveValue('');
  await expect(field(page, 'Famille').locator('option')).toHaveCount(25); // « Aucune », puis les vingt-quatre
  await button(page, 'Retour').click();

  const open = async () => {
    await expect(query(page)).toBeVisible(); // la fiche d'avant finit de sortir
    await query(page).fill('pain maison');
    await button(page, 'Plus : Pain maison').click();
    await button(page, 'Modifier la fiche').click();
  };
  await open();
  await expect(field(page, 'Famille').locator('option:checked')).toHaveText('Aucune');
  await field(page, 'Famille').selectOption('Autre matière grasse');
  await checkScreen(page, 'aliment-famille');
  await button(page, 'Enregistrer').click();
  await open();
  await expect(field(page, 'Famille').locator('option:checked')).toHaveText('Autre matière grasse');
  await field(page, 'Famille').selectOption('Aucune');
  await button(page, 'Enregistrer').click();
  await open();
  await expect(field(page, 'Famille').locator('option:checked')).toHaveText('Aucune');
  await button(page, 'Retour').click();
  await page.getByRole('button', { name: 'Terminé' }).click();
  await expect(page.getByRole('main').getByRole('button', { name: /^Pain maison/ })).toContainText(/250\skcal/);
});

test('D4 une fiche interrompue se retrouve, au-dessus de sa recherche', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await search(page, 'granola');
  await button(page, 'Créer “granola”').click();
  await field(page, 'Calories').fill('450');
  await page.waitForTimeout(300);
  await page.reload();
  await expect(field(page, 'Nom')).toHaveValue('granola');
  await expect(field(page, 'Calories')).toHaveValue('450');
  await button(page, 'Retour').click();
  await expect(query(page)).toHaveValue('granola');
});
