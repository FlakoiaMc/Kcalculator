import { expect, test, type Page } from '@playwright/test';
import { addFood, openApp, plus } from './app.ts';

/**
 * Recette de l'étape 1 (PRD, partie 17), par l'écran seul, comme le ferait l'utilisateur : base neuve, vraie table Ciqual,
 * réseau coupé dès que l'appli est là.
 */
test.use({ serviceWorkers: 'allow' }); // l'appli se recharge réseau coupé

const NOW = '2026-12-23T12:30';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
/** Par son rôle : la feuille qui s'en va, encore dessinée, ne compte plus. */
const search = (page: Page) => page.getByRole('searchbox', { name: 'Chercher un aliment' });
const card = (page: Page, name: RegExp) => page.getByRole('main').getByRole('button', { name });
const headline = (page: Page, text: string) => expect(button(page, new RegExp(`^${text.replaceAll(' ', '\\s')}$`))).toBeVisible();
const total = (page: Page, text: string) => expect(page.getByRole('dialog').getByText(new RegExp(text.replaceAll(' ', '\\s')))).toBeVisible();

async function start(page: Page) {
  await openApp(page, { now: NOW });
  await plus(page).click();
  await expect(page.getByText("La base d'aliments")).toHaveCount(0);
  await done(page);
  await page.evaluate(async () => void (await navigator.serviceWorker.ready)); // toute l'appli est en cache
  await page.context().setOffline(true);
}

async function done(page: Page) {
  await button(page, 'Terminé').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Le repas du PRD : 2 œufs, 150 g de riz blanc cuit, 1 tomate. Le + des trois aliments, puis « Terminé » : 5 gestes. */
async function lunch(page: Page) {
  await addFood(page, 'oeuf', 'Oeuf cru');
  await addFood(page, 'riz blanc cuit', 'Riz blanc, cuit, sans sel ajouté');
  await addFood(page, 'tomate', 'Tomate sans précision, crue (aliment moyen)');
  await done(page);
}

test('étape 1 une journée entière, réseau coupé : noter, corriger, fixer ses cibles, copier hier, tout retrouver', async ({ page }) => {
  await start(page);
  await lunch(page);

  // Les mesures font déjà 150 g de riz et une tomate : reste à passer à 2 œufs.
  await card(page, /^Oeuf cru, riz blanc, tomate sans précision/).click();
  const field = page.getByRole('textbox', { name: 'Quantité' });
  await expect(button(page, /^Riz blanc, cuit, sans sel ajouté, 1 fois bol de riz cuit, 150 grammes/)).toBeVisible();
  await button(page, /^Oeuf cru, /).click();
  await field.fill('2');
  await field.blur();
  await button(page, 'Retour').click();
  await headline(page, '396 kcal mangées');
  for (const macro of ['18 g', '54 g', '11 g']) await expect(page.getByRole('main').getByText(macro.replace(' ', '\u00a0'), { exact: true }).first()).toBeVisible();

  // Ses cibles : le grand chiffre devient un reste.
  await button(page, 'Choisir mes cibles').click();
  await page.getByRole('textbox', { name: 'Calories' }).fill('1961');
  await page.getByRole('textbox', { name: 'Protéines' }).fill('140');
  await page.getByRole('textbox', { name: 'Lipides' }).fill('61');
  await button(page, 'Enregistrer').click();
  await headline(page, '1 565 kcal restantes');

  // Le lendemain : copier hier en un geste, puis changer la copie sans toucher à hier.
  await page.clock.setFixedTime(new Date('2026-12-24T12:30'));
  await page.reload();
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
  await button(page, "Copier d'hier").click();
  await expect(page.getByText('1 entrée copiée')).toBeVisible();
  await headline(page, '1 565 kcal restantes');
  await card(page, /^Oeuf cru, riz blanc, tomate/).click();
  await button(page, /^Riz blanc, cuit/).click();
  await page.getByRole('radio', { name: 'g', exact: true }).click();
  await expect(field).toHaveValue('150');
  await field.fill('200');
  await field.blur();
  await button(page, 'Retour').click();
  await headline(page, '1 488 kcal restantes');
  await button(page, /^mercredi 23 décembre/).click();
  await headline(page, '1 565 kcal restantes');

  // Appli relancée, toujours sans réseau : tout est là.
  await page.reload();
  await headline(page, '1 488 kcal restantes');
});

test('étape 1 créer un aliment introuvable, l’ajouter, le retrouver en « Déjà utilisés »', async ({ page }) => {
  await start(page);
  await plus(page).click();
  await search(page).fill('brouzouf');
  await expect(page.getByText('Rien pour “brouzouf”.')).toBeVisible();
  await button(page, 'Créer “brouzouf”').click();
  await expect(page.getByRole('textbox', { name: 'Nom' })).toHaveValue('brouzouf');
  await page.getByRole('textbox', { name: 'Calories' }).fill('120');
  await button(page, /^(Créer|Enregistrer)$/).click();
  await total(page, '1 aliment · 120 kcal');
  await expect(search(page)).toHaveValue('');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^brouzouf/ })).toBeVisible();
  await done(page);
  await headline(page, '120 kcal mangées');
});

test('étape 1 supprimer par erreur se rattrape, une valeur inconnue ne vaut jamais zéro', async ({ page }) => {
  await start(page);
  await lunch(page);
  await button(page, /^Plus : Oeuf cru/).click();
  await button(page, 'Supprimer').click();
  await expect(page.getByText('Rien noté', { exact: true })).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(card(page, /^Oeuf cru, riz blanc/)).toBeVisible();

  await plus(page).click();
  await search(page).fill('plat de mamie');
  await button(page, 'Créer “plat de mamie”').click();
  await button(page, /^(Créer|Enregistrer)$/).click();
  await done(page);
  await expect(page.getByRole('button', { name: /^au moins/ })).toBeVisible();
  await button(page, '1 ligne à compléter').click();
  await expect(page.getByRole('region', { name: 'Repas', exact: true })).toBeVisible();
});
