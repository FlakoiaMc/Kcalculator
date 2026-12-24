import { expect, test, type Page } from '@playwright/test';
import { NUTRIENTS } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import { writeState } from '../src/db/state.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** L'écran d'une recette (partie 6), ouvert comme une saisie interrompue (D4). Le décor est en SQL. */
const DAY = '2026-12-24';
interface Line {
  /** Code Ciqual ; null : ligne sans aliment, ses valeurs inconnues. */
  code: string | null;
  name?: string;
  quantity: number;
}
const RICE: Line = { code: '9104', quantity: 600 };
const EGG: Line = { code: '22000', quantity: 200 };

async function openRecipe(page: Page, lines: Line[], more: { portions?: number; cooked?: number; open?: number; draft?: `draft.${string}` } = {}) {
  const seed = async (db: Db) => {
    await db.run('INSERT INTO recipe (id, name, yield_portions, cooked_weight) VALUES (1, ?, ?, ?)', [
      'Riz sauté', more.portions ?? 1, more.cooked ?? null,
    ]);
    for (const [i, { code, name, quantity }] of lines.entries()) {
      const values = NUTRIENTS.join();
      if (code)
        await db.run(
          `INSERT INTO recipe_line (id, recipe_id, position, food_id, name, quantity, basis, ${values})
           SELECT ?, 1, ?, id, name, ?, basis, ${values} FROM food_current WHERE source = 'ciqual' AND source_code = ?`,
          [i + 1, i, quantity, code],
        );
      else await db.run('INSERT INTO recipe_line (id, recipe_id, position, name, quantity) VALUES (?, 1, ?, ?, ?)', [i + 1, i, name!, quantity]);
    }
    const screen = { name: 'recipe', recipeId: 1, ...(more.open && { lineId: more.open }) };
    await writeState(db, more.draft ?? 'draft.decor', { value: 0, layers: [{ id: 1, kind: 'screen', screen }], day: DAY, leftOn: DAY });
  };
  await openApp(page, { now: `${DAY}T13:05`, seed });
  await expect(page.getByLabel('Nom')).toHaveValue('Riz sauté');
}

const row = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: new RegExp(`^${name}`) });
const field = (page: Page, name: string) => page.getByRole('textbox', { name });
const portion = (page: Page) => page.getByRole('group', { name: "Valeurs d'une portion" });
const act = async (page: Page, name: string, action: string) => {
  await page.getByRole('button', { name: `Plus : ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: action }).click();
};
/** Quitte l'écran, puis regarde s'il se rouvre : le brouillon du décor, lui, y ramène toujours. */
const reopen = async (page: Page) => {
  await page.waitForTimeout(600); // la base de repli s'écrit un peu après
  await page.reload();
};

test('R1 lignes pour tout le plat, portions et poids cuit ; les valeurs sont celles d’une portion', async ({ page }) => {
  await openRecipe(page, [RICE, EGG], { portions: 4 });
  await expect(row(page, 'Riz blanc')).toContainText('600 g');
  await expect(portion(page)).toContainText('303 kcal'); // (930 + 280) ÷ 4 = 302,5
  await expect(page.getByRole('heading', { name: 'Pour tout le plat' })).toBeVisible();
  await field(page, 'Portions').fill('2');
  await expect(portion(page)).toContainText('605 kcal');
  await expect(field(page, 'Poids cuit')).toHaveValue('');
  await expect(field(page, 'Poids cuit')).toHaveAttribute('placeholder', '?');
  await field(page, 'Poids cuit').fill('1200');
  await field(page, 'Poids cuit').blur();
  await expect(field(page, 'Poids cuit')).toHaveValue('1\u202f200');
  await field(page, 'Poids cuit').fill('');
  await field(page, 'Poids cuit').blur();
  await expect(field(page, 'Poids cuit')).toHaveValue('');
});

test('R1 chaque changement s’écrit aussitôt : relue, la recette les a tous', async ({ page }) => {
  await openRecipe(page, [RICE, EGG], { portions: 4 });
  await field(page, 'Nom').fill('Riz du dimanche');
  await field(page, 'Poids cuit').fill('900');
  await field(page, 'Portions').fill('3');
  await row(page, 'Riz blanc').click();
  await field(page, 'Quantité').fill('300');
  await expect(row(page, 'Riz blanc')).toContainText('300 g');
  await reopen(page);
  await expect(field(page, 'Nom')).toHaveValue('Riz du dimanche');
  await expect(field(page, 'Poids cuit')).toHaveValue('900');
  await expect(field(page, 'Portions')).toHaveValue('3');
  await expect(row(page, 'Riz blanc')).toContainText('300 g');
});

test('R1 le nom ne peut pas être vide : effacé lettre à lettre, celui d’avant revient', async ({ page }) => {
  await openRecipe(page, [RICE]);
  const name = field(page, 'Nom');
  await name.click();
  await name.press('End');
  for (let i = 0; i < 'Riz sauté'.length; i++) await name.press('Backspace');
  await expect(name).toHaveValue('');
  await name.blur();
  await expect(name).toHaveValue('Riz sauté');
});

test('J12 une ligne touchée ouvre l’éditeur de l’entrée, une seule à la fois ; changer de mesure garde le poids', async ({ page }) => {
  await openRecipe(page, [RICE, EGG], { open: 1 });
  await expect(field(page, 'Quantité')).toHaveValue('600');
  await row(page, 'Oeuf cru').click();
  await expect(field(page, 'Quantité')).toHaveCount(1);
  await page.getByRole('radio', { name: 'œuf sans coquille' }).click();
  await expect(field(page, 'Quantité')).toHaveValue('4');
  await expect(row(page, 'Oeuf cru')).toContainText('200 g');
});

test('J15 une ligne supprimée revient par « Annuler », même la dernière', async ({ page }) => {
  await openRecipe(page, [RICE]);
  await act(page, 'Riz blanc', 'Supprimer');
  await expect(row(page, 'Riz blanc')).toHaveCount(0);
  await expect(portion(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(row(page, 'Riz blanc')).toContainText('600 g');
  await expect(portion(page)).toContainText('930 kcal');
});

test('J19 une ligne sans aliment laisse « ? » et « au moins », et se complète par la feuille d’ajout', async ({ page }) => {
  await openRecipe(page, [RICE, { code: null, name: 'Sauce maison', quantity: 50 }]);
  await expect(portion(page)).toContainText('au moins 930 kcal');
  await expect(row(page, 'Sauce maison')).toContainText('? kcal');
  await page.getByRole('group', { name: 'Compléter Sauce maison' }).getByRole('button', { name: 'Chercher' }).click();
  await expect(page.getByRole('dialog', { name: "Changer l'aliment" })).toBeVisible();
});

test('R1 la feuille d’ajout verse l’aliment dans la recette et ouvre sa ligne ; J13 le changer garde le poids', async ({ page }) => {
  await openRecipe(page, []);
  await page.getByRole('button', { name: 'Ajouter un aliment' }).click();
  await page.getByRole('searchbox').fill('riz blanc');
  await page.getByRole('button', { name: /^Riz blanc, cuit, sans sel/ }).click();
  await field(page, 'Quantité').fill('2'); // deux bols de 150 g
  await expect(row(page, 'Riz blanc')).toContainText('300 g');
  await act(page, 'Riz blanc', "Changer l'aliment");
  await page.getByRole('searchbox').fill('oeuf cru');
  await page.getByRole('button', { name: /^Oeuf cru/ }).first().click();
  await expect(row(page, 'Oeuf cru')).toContainText('300 g');
  await expect(row(page, 'Riz blanc')).toHaveCount(0);
  await expect(field(page, 'Quantité')).toBeVisible();
});

test('R1 quittée sans ligne, une recette disparaît ; avec une ligne, elle reste', async ({ page }) => {
  await openRecipe(page, []);
  await page.getByRole('button', { name: 'Ajouter un aliment' }).click();
  await expect(page.getByRole('searchbox', { name: 'Chercher un aliment' })).toBeFocused();
  await page.getByRole('button', { name: 'Terminé' }).click();
  await expect(field(page, 'Nom')).toHaveValue('Riz sauté'); // fermer la feuille ne quitte pas la recette
  await page.getByRole('button', { name: 'Retour' }).click();
  await reopen(page); // le brouillon du décor rouvre une recette qui n'est plus : retour à l'accueil
  await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toBeVisible();
  await expect(field(page, 'Nom')).toHaveCount(0);
});

test('R1 quittée avec une ligne, la recette reste, même par le geste retour', async ({ page }) => {
  await openRecipe(page, [RICE]);
  await page.goBack();
  await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toBeVisible();
  await reopen(page);
  await expect(field(page, 'Nom')).toHaveValue('Riz sauté');
});

test('D4 interrompue avec une ligne, une recette est déjà gardée : l’accueil s’ouvre', async ({ page }) => {
  await openRecipe(page, [RICE], { draft: 'draft.recipe' });
  await reopen(page);
  await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toBeVisible();
  await expect(field(page, 'Nom')).toHaveCount(0);
});

test('D4 vidée puis interrompue, la recette se rouvre au lancement', async ({ page }) => {
  await openRecipe(page, [RICE], { draft: 'draft.recipe' });
  await act(page, 'Riz blanc', 'Supprimer');
  await expect(row(page, 'Riz blanc')).toHaveCount(0);
  await reopen(page);
  await expect(field(page, 'Nom')).toHaveValue('Riz sauté');
});

test('R5 « Supprimer la recette » se confirme', async ({ page }) => {
  await openRecipe(page, [RICE]);
  const remove = page.getByRole('button', { name: 'Supprimer la recette' });
  await remove.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('Les repas déjà notés ne changent pas.');
  await sheet.getByRole('button', { name: 'Annuler' }).click();
  await expect(row(page, 'Riz blanc')).toBeVisible();
  await remove.click();
  await sheet.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toBeVisible();
  await reopen(page);
  await expect(page.getByRole('button', { name: 'Ajouter', exact: true })).toBeVisible();
  await expect(field(page, 'Nom')).toHaveCount(0);
});

test('Partie 16 l’écran d’une recette, remplie puis vide', async ({ page }) => {
  await openRecipe(page, [RICE, EGG, { code: null, name: 'Sauce maison', quantity: 50 }], { portions: 4, cooked: 1200, open: 2 });
  await expect(field(page, 'Quantité')).toBeVisible();
  await checkScreen(page, 'recette-fiche-remplie');
});

test('Partie 16 les valeurs d’une portion', async ({ page }) => {
  await openRecipe(page, [RICE], { portions: 4 });
  await checkScreen(page, 'recette-fiche-portion');
});

test('Partie 16 l’écran d’une recette vide', async ({ page }) => {
  await openRecipe(page, []);
  await checkScreen(page, 'recette-fiche-vide');
});
