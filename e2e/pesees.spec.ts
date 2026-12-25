import { expect, test, type Page } from '@playwright/test';
import { weigh } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { openApp } from './app.ts';
import { month } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** L'écran Pesées (S1) : ajouter à une date, corriger, supprimer, viser un poids. */
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const screen = (page: Page) => page.getByRole('region', { name: 'Pesées' });
const rows = (page: Page, name: string) => screen(page).getByRole('list', { name }).getByRole('listitem');
const toBody = async (page: Page) => {
  await page.getByRole('navigation').getByRole('button', { name: 'Analyse' }).click();
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
};
const open = async (page: Page, seed: (db: Db) => Promise<void> = async () => {}) => {
  await openApp(page, { now: '2026-12-24T18:30', seed });
  await toBody(page);
  await button(page, /^(Visé|Choisir un poids visé)/).click();
  await expect(screen(page).getByRole('heading', { name: 'Pesées' })).toBeVisible();
};
const three = async (db: Db) => {
  await weigh(db, '2026-11-30', 81);
  await weigh(db, '2026-12-02', 81.4);
  await weigh(db, '2026-12-09', 80.2);
};

test('S1 ajouter à une date choisie : la pesée du jour touché est remplacée, « Annuler » la rend', async ({ page }) => {
  await open(page, three);
  await expect(rows(page, 'Décembre 2026')).toHaveText([/Mercredi 9 décembre 80,2\s*kg −1,2\s*kg/, /Mercredi 2 décembre 81,4\s*kg \+0,4\s*kg/]);
  await button(page, 'Ajouter une pesée').click();
  const field = page.getByRole('textbox', { name: 'Poids', exact: true });
  await expect(field).toHaveValue('80,2');
  await field.fill('79,9');
  await button(page, "Date, Aujourd'hui").click();
  await button(page, 'vendredi 25 décembre').click();
  await expect(page.getByText("Choisis aujourd'hui ou un jour passé.")).toBeVisible();
  await expect(button(page, 'Enregistrer')).toBeDisabled();
  await button(page, 'Date, Demain').click();
  await button(page, 'mercredi 9 décembre').click();
  await button(page, 'Enregistrer').click();
  await expect(rows(page, 'Décembre 2026').first()).toHaveText(/79,9\s*kg −1,5\s*kg/);
  await expect(rows(page, 'Décembre 2026'), 'une par jour').toHaveCount(2);
  await button(page, 'Annuler').click();
  await expect(rows(page, 'Décembre 2026').first()).toHaveText(/80,2\s*kg/);
});

test('S1 corriger une pesée, puis la supprimer et l’annuler', async ({ page }) => {
  await open(page, three);
  await button(page, /^Mercredi 2 décembre/).click();
  await checkScreen(page, 'pesees-corriger');
  await page.getByRole('textbox', { name: 'Poids', exact: true }).fill('81,8');
  await button(page, 'Enregistrer').click();
  await expect(rows(page, 'Décembre 2026').last()).toHaveText(/81,8\s*kg \+0,8\s*kg/);
  await button(page, 'Plus : Mercredi 2 décembre').click();
  await button(page, 'Supprimer').click();
  await expect(rows(page, 'Décembre 2026')).toHaveCount(1);
  await button(page, 'Annuler').click();
  await expect(rows(page, 'Décembre 2026')).toHaveCount(2);
});

test('S2 le poids visé se choisit, se garde et s’efface', async ({ page }) => {
  await open(page);
  await checkScreen(page, 'pesees-vide');
  const goal = page.getByRole('textbox', { name: 'Poids visé' });
  await goal.fill('75,5');
  await goal.blur();
  await button(page, 'Retour').click();
  await button(page, /^Visé : 75,5\s*kg$/).click();
  await expect(goal).toHaveValue('75,5');
  await goal.fill('');
  await goal.blur();
  await button(page, 'Retour').click();
  await expect(button(page, 'Choisir un poids visé')).toBeVisible();
});

test('S1 « 102,4 kg » tient à côté de la balance, même à 320 px', async ({ page }) => {
  await open(page, (db) => weigh(db, '2026-12-24', 102.4));
  await page.setViewportSize({ width: 320, height: 844 });
  // D'un seul coup : mesurés l'un après l'autre, l'écran qui glisse encore les décale.
  const gap = await screen(page).evaluate((box) => box.querySelector('[data-decor]')!.getBoundingClientRect().left - box.querySelector('small')!.getBoundingClientRect().right);
  expect(gap).toBeGreaterThan(0);
});

test('S1 trois mois de pesées : l’écran', async ({ page }) => {
  await open(page, month);
  await expect(screen(page).getByRole('list', { name: 'Octobre 2026' })).toBeAttached();
  await checkScreen(page, 'pesees-plein');
});

test('S1 de l’accueil au poids enregistré : trois gestes, le clavier ouvert dans le deuxième', async ({ page }) => {
  await openApp(page, { now: '2026-12-24T07:10', seed: three });
  await page.evaluate(() => {
    const counted = Object.assign(window, { gestures: 0 });
    addEventListener('click', () => counted.gestures++, true);
  });
  await page.getByRole('navigation').getByRole('button', { name: 'Analyse' }).click();
  await expect(page.getByRole('heading', { name: 'Calories par jour' }), 'l’onglet a lu la dernière pesée').toBeVisible();
  // Lu avant la fin du toucher : plus tard, iOS n'ouvre pas le clavier.
  const ready = await button(page, 'Peser').evaluate((peser: HTMLElement) => {
    peser.click();
    return document.activeElement?.getAttribute('aria-label');
  });
  expect(ready).toBe('Poids du jour');
  await expect(page.getByRole('textbox', { name: 'Poids du jour' })).toHaveValue('80,2');
  await page.keyboard.type('79,9'); // remplace le poids proposé, sans rien effacer d'abord
  await expect(page.getByRole('textbox', { name: 'Poids du jour' })).toHaveValue('79,9');
  const { y, height } = (await button(page, 'Enregistrer').boundingBox())!;
  expect(y + height, 'au-dessus du clavier, 390 px sur un iPhone de 844').toBeLessThan(page.viewportSize()!.height - 390);
  await button(page, 'Enregistrer').click();
  await expect(page.getByText(/^79,9\skg notés\.$/)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { gestures: number }).gestures)).toBe(3);
  await page.getByRole('radio', { name: 'Corps' }).check({ force: true });
  await expect(page.getByRole('main').getByText(/^79,9\skg$/).first()).toBeVisible();
});

test('S1 l’écran s’ouvre sur la dernière pesée, son jour et l’écart depuis la première', async ({ page }) => {
  await open(page, three);
  await expect(screen(page)).toContainText(/80,2\skg\s*mercredi 9 décembre\s*−0,8\skg depuis le 30\snov\./i);
  await button(page, 'Ajouter une pesée').click();
  await expect(page.getByRole('textbox', { name: 'Poids', exact: true })).toBeFocused();
  await checkScreen(page, 'pesees-ajouter');
});

test('D4 une correction interrompue se rouvre avec son poids et sa date ; quittée ou enregistrée, elle ne revient pas', async ({ page }) => {
  await open(page, three);
  const field = page.getByRole('textbox', { name: 'Poids', exact: true });
  const relaunch = async () => {
    await page.waitForTimeout(400);
    await page.reload();
    await page.getByRole('navigation', { includeHidden: true }).waitFor();
    await page.waitForTimeout(500);
  };
  await button(page, /^Mercredi 2 décembre/).click();
  await field.fill('81,8');
  await button(page, /^Date, /).click();
  await button(page, 'jeudi 3 décembre').click();
  await relaunch();
  await expect(field).toHaveValue('81,8');
  await expect(button(page, /^Date, .*3 décembre$/)).toBeVisible();
  await button(page, 'Enregistrer').click();
  await expect(rows(page, 'Décembre 2026').last()).toHaveText(/Jeudi 3 décembre 81,8\s*kg/);
  await relaunch();
  await expect(screen(page), 'enregistrée').toHaveCount(0);

  await toBody(page);
  await button(page, 'Choisir un poids visé').click();
  await button(page, 'Ajouter une pesée').click();
  await field.fill('77');
  await button(page, 'Retour').click();
  await button(page, 'Choisir un poids visé').click();
  await expect(field, 'quittée').toHaveCount(0);
  await relaunch();
  await expect(screen(page)).toHaveCount(0);
});
