import { expect, test, type Page } from '@playwright/test';
import { weigh, writeBody, writeWeek } from '../src/db/body.ts';
import type { Db } from '../src/db/db.ts';
import { applyProposal } from '../src/db/setups.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets, setSportMode } from '../src/db/targets.ts';
import { addWorkout } from '../src/db/workouts.ts';
import { openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

/** Noter une séance (S6, S7), le sport compris ou non dans la cible (C20), le report (C21). */
const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const now = `${TODAY}T18:30`;
const CUT = { kcal: 1961, protein: 192, carbs: 136, fat: 72 };
const dialog = (page: Page) => page.getByRole('dialog');
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const says = (page: Page, text: string) => expect(dialog(page)).toContainText(new RegExp(text.replaceAll(' ', '\\s')));

/** Le profil du PRD, en Sèche depuis hier. */
async function profile(db: Db) {
  await writeBody(db, { sex: 'male', birth: '1996-06-15', height: 180, body_fat: null, formula: 'mifflin' });
  await weigh(db, YESTERDAY, 80);
  const trace = { day: YESTERDAY, kg: 80, bmr: 1780, nap: 1.377, dej: 2451, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false };
  return applyProposal(db, { target: CUT, goal: 'cut', delta: -0.2, sport_mode: 'included', trace, setupId: null }, CUT, YESTERDAY);
}
const YOGA = { time: '08:00', activity_id: 'yoga', name: 'Yoga doux (hatha)', minutes: 45, met: 2.5, net_kcal: 61 };
const openSport = async (page: Page) => {
  await button(page, 'Ajouter').click();
  await button(page, 'Sport').click();
};

test('S6 quatre gestes : +, Sport, la dernière activité, « Noter » ; sa durée revient, les calories sont annoncées', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db);
      await addWorkout(db, { ...YOGA, day: YESTERDAY });
    },
  });
  await openSport(page);
  await expect(dialog(page).getByRole('searchbox')).toBeFocused();
  await expect(dialog(page).getByRole('listitem')).toHaveCount(61);
  await expect(dialog(page).getByRole('listitem').first()).toContainText('Yoga doux');
  await checkScreen(page, 'sport-choix');
  await button(page, /^Yoga doux/).click();
  await expect(page.getByRole('textbox', { name: 'Durée, en minutes' })).toHaveValue('45');
  await says(page, '61 kcal');
  await says(page, 'Déjà comptée dans ta cible.');
  await button(page, 'Noter').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.getByText('Séance notée')).toBeVisible();
  await expect(page.getByRole('main').getByText('Yoga doux (hatha)')).toBeVisible();
  await button(page, 'Annuler').click();
  await expect(page.getByRole('main').getByText('Yoga doux (hatha)')).toHaveCount(0);
});

test('D4 S6 l’appli tuée au milieu d’une séance : la feuille revient, réglages compris ; notée, elle ne revient plus', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => void (await profile(db)) });
  await openSport(page);
  await dialog(page).getByRole('searchbox').fill('natation');
  await dialog(page).getByRole('listitem').first().getByRole('button').click();
  await page.getByRole('textbox', { name: 'Durée, en minutes' }).fill('35');
  await page.waitForTimeout(500); // le temps de l'écrire
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Durée, en minutes' })).toHaveValue('35');
  await expect(dialog(page)).toContainText(/[Nn]atation|[Nn]age/);
  await button(page, 'Noter').click();
  await expect(page.getByText('Séance notée')).toBeVisible();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(button(page, 'Ajouter')).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
});

test('S6 la course suit l’allure ; sport non compris, l’ajout au budget est annoncé (C20)', async ({ page }) => {
  await openApp(page, { now, seed: async (db) => setSportMode(db, await profile(db), 'daily', YESTERDAY) });
  await openSport(page);
  await dialog(page).getByRole('searchbox').fill('quidditch');
  await expect(page.getByText('Rien pour “quidditch”.')).toBeVisible();
  await dialog(page).getByRole('searchbox').fill('footing');
  await button(page, /^Course à pied/).click();
  await says(page, '638 kcal');
  await says(page, '\\+510 kcal à ton budget');
  await checkScreen(page, 'sport-course');
  await dialog(page).getByRole('radio', { name: /^30/ }).check({ force: true });
  await expect(page.getByRole('textbox', { name: 'Durée, en minutes' })).toHaveValue('30');
  await says(page, '319 kcal');
  await dialog(page).getByRole('radio', { name: /^60/ }).check({ force: true });
  await page.getByRole('textbox', { name: /^Allure/ }).fill('5:00');
  await says(page, '764 kcal');
});

test('S6 sans corps renseigné, les calories se tapent, et « Noter » les attend', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await openSport(page);
  await dialog(page).getByRole('searchbox').fill('padel');
  await button(page, /^Padel/).click();
  await expect(page.getByRole('textbox', { name: 'Calories' })).toHaveValue('');
  await expect(button(page, 'Noter')).toBeDisabled();
  await checkScreen(page, 'sport-sans-corps');
  await page.getByRole('textbox', { name: 'Calories' }).fill('300');
  await button(page, 'Noter').click();
  await expect(page.getByRole('main').getByText('Padel')).toBeVisible();
});

test('S6 la même feuille modifie une séance ; au choix, les calories se tapent', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      await profile(db);
      await addWorkout(db, { ...YOGA, day: TODAY });
    },
  });
  await page.getByRole('main').getByRole('button', { name: /^Yoga doux/ }).click();
  await expect(button(page, 'Enregistrer')).toBeVisible();
  await button(page, 'Taper les calories').click();
  await expect(page.getByRole('textbox', { name: 'Calories' })).toHaveValue('61');
  await page.getByRole('textbox', { name: 'Calories' }).fill('90');
  await button(page, 'Enregistrer').click();
  await page.getByRole('main').getByRole('button', { name: /^Yoga doux/ }).click();
  await expect(page.getByRole('textbox', { name: 'Calories' })).toHaveValue('90');
  await expect(button(page, 'Calculer les calories')).toBeVisible();
});

test('C20 « Ma cible contient déjà mon sport » se règle par setup ; l’estimation ignore alors les sports', async ({ page }) => {
  await openApp(page, {
    now,
    seed: async (db) => {
      const sports = [{ id: 'run', hours: 3.5, pace: 6 }];
      const id = await profile(db);
      await writeWeek(db, { hours: {}, mets: {}, sports });
      const { napOf } = await import('../src/ui/setups/sport.ts');
      await db.run("UPDATE setup SET estimate = json_set(estimate, '$.nap', ?) WHERE id = ?", [napOf({ hours: {}, mets: {}, sports }, 'included'), id]);
      const layers = ['targets', 'setups'].map((name, i) => ({ id: i + 1, kind: 'screen', screen: { name } }));
      await writeState(db, 'draft.setup', { value: null, layers, day: TODAY, leftOn: TODAY });
    },
  });
  const own = page.getByRole('switch', { name: 'Ma cible contient déjà mon sport' });
  await expect(own).toBeChecked();
  await own.click();
  await expect(own).not.toBeChecked();
  await expect(page.getByText('Cette cible compte encore les sports de ta semaine type.')).toBeVisible();
  await checkScreen(page, 'sport-setups');
  await button(page, "Refaire l'estimation").click();
  const result = page.getByRole('group', { name: 'Résultat' });
  await expect(result).toContainText(/1\s961\skcal/);
  await expect(page.getByText(/^Ces sports n'entrent pas dans ce calcul/)).toBeVisible();
  await checkScreen(page, 'sport-estimation');
  await button(page, 'Utiliser').click();
  await expect(own).not.toBeChecked();
  await expect(page.getByText('Cette cible compte encore les sports de ta semaine type.')).toHaveCount(0);
});

test('C21 le report est éteint ; allumé, son plafond part de 200 et va de 50 à 500', async ({ page }) => {
  await openApp(page, { now, seed: (db) => saveTargets(db, CUT, YESTERDAY) });
  await button(page, 'Réglages').click();
  const report = page.getByRole('switch', { name: /^Report/ });
  await expect(report).not.toBeChecked();
  await report.click();
  const cap = page.getByRole('textbox', { name: 'Plafond', exact: true });
  await expect(cap).toHaveValue('200');
  await checkScreen(page, 'sport-report');
  await cap.fill('900');
  await cap.blur();
  await expect(cap).toHaveValue('500');
  await report.click();
  await expect(cap).toHaveCount(0);
});

test('C21 sans cible, le report attend', async ({ page }) => {
  await openApp(page, { now, seed: async () => {} });
  await button(page, 'Réglages').click();
  await expect(page.getByText("Choisis d'abord tes cibles.")).toBeVisible();
  await expect(page.getByRole('switch', { name: /^Report/ })).toBeDisabled();
});
