import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { addFood, createEntry } from '../src/db/journal.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** « Copier vers… » et « Enregistrer comme recette » : d'une carte, d'une section, d'un jour. */
const [TODAY, now] = ['2026-12-24', '2026-12-24T18:40'];

async function rice(db: Db, time: string, name: string) {
  const id = await createEntry(db, { day: TODAY, time, name });
  const food = await db.get<{ id: number }>("SELECT id FROM food WHERE source_code = '9104'");
  await addFood(db, id, food!.id, { quantity: 100, unit_label: 'g', unit_amount: 1 });
}
/** Un petit-déjeuner, deux déjeuners. */
const day = async (db: Db) => {
  await rice(db, '08:00', 'Riz au lait');
  await rice(db, '12:30', 'Riz blanc');
  await rice(db, '13:00', 'Riz soufflé');
};

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Copier vers' });
const pick = (page: Page, name: string) => sheet(page).getByRole('button', { name, exact: true }).click();
const cards = (page: Page) => page.getByRole('main').getByRole('listitem');

test('J22 une section se copie vers plusieurs jours choisis au calendrier ; « Annuler » les vide tous', async ({ page }) => {
  await openApp(page, { now, seed: day });
  await expect(cards(page)).toHaveCount(3);
  await checkScreen(page, 'copier-accueil');
  await button(page, 'Plus : Midi').click();
  await button(page, 'Copier vers…').click();
  await expect(sheet(page).getByText('Midi')).toBeVisible();
  await expect(button(page, 'Copier')).toBeDisabled();
  await pick(page, 'vendredi 25 décembre');
  await pick(page, 'samedi 26 décembre');
  await pick(page, 'dimanche 27 décembre');
  await pick(page, 'samedi 26 décembre'); // un second toucher le retire
  await expect(sheet(page).getByText('2 entrées sur 2 jours')).toBeVisible();
  await checkScreen(page, 'copier-vers');
  await button(page, 'Copier').click();
  await expect(page.getByText('2 entrées copiées sur 2 jours')).toBeVisible();
  await button(page, /^dimanche 27 décembre/).click();
  await expect(cards(page)).toHaveText([/Riz blanc.*12:30/, /Riz soufflé.*13:00/]);
  await button(page, 'Annuler').click();
  await expect(cards(page)).toHaveCount(0);
  await button(page, /^vendredi 25 décembre/).click();
  await expect(button(page, "Copier d'hier")).toBeVisible(); // un jour vide, la veille non (J34)
  await expect(cards(page)).toHaveCount(0);
});

test('J22 I16 tout le jour se copie depuis son titre, sauf une entrée en attente ; un jour vide n’a pas de ⋯', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await day(db), await createEntry(db, { day: TODAY, time: '17:00', name: 'couscous' })) });
  await expect(button(page, 'Plus : Soir')).toHaveCount(0); // rien d'autre qu'une attente
  await button(page, "Plus : Aujourd'hui").click();
  await button(page, 'Copier vers…').click();
  await pick(page, 'vendredi 25 décembre');
  await expect(sheet(page).getByText('3 entrées sur 1 jour')).toBeVisible();
  await button(page, 'Copier').click();
  await expect(page.getByText('3 entrées copiées, 1 en attente laissée')).toBeVisible();
  await button(page, /^samedi 26 décembre/).click();
  await expect(button(page, "Copier d'hier")).toBeVisible();
  await expect(page.getByRole('button', { name: /^Plus : / })).toHaveCount(0);
});

test('R5 « Enregistrer comme recette », sur la carte et dans l’entrée, ouvre la recette', async ({ page }) => {
  await openApp(page, { now, seed: day });
  await button(page, 'Plus : Riz soufflé').click();
  await button(page, 'Enregistrer comme recette').click();
  await expect(page.getByRole('region', { name: 'Recette' })).toBeVisible();
  await button(page, 'Retour').click();
  await page.getByRole('button', { name: /^Riz blanc,/ }).click();
  await checkScreen(page, 'copier-entree');
  await button(page, 'Plus : Repas').click();
  await expect(page.getByRole('dialog').getByRole('listitem')).toHaveText(['Copier vers…', 'Enregistrer comme recette', 'Changer le jour']);
  await page.keyboard.press('Escape');
  await button(page, 'Enregistrer comme recette').click(); // la rangée, sous les aliments
  await expect(page.getByRole('region', { name: 'Recette' })).toBeVisible();
});
