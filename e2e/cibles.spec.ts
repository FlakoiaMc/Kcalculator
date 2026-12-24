import { expect, test, type Page } from '@playwright/test';
import type { Target } from '../src/core/types.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets } from '../src/db/targets.ts';
import { databaseFile, openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const CUT: Target = { kcal: 1961, protein: 140, carbs: 213, fat: 61 };

/** Un brouillon rouvre l'écran (D4) : l'essai ne dépend pas de l'accueil. `saved` : la cible d'hier. */
const open = async (page: Page, saved?: Target, value: unknown = null) => {
  const seed = async (db: Parameters<typeof writeState>[0]) => {
    if (saved) await saveTargets(db, saved, YESTERDAY);
    const layers = [{ id: 1, kind: 'screen', screen: { name: 'targets' } }];
    await writeState(db, 'draft.targets', { value, layers, day: TODAY, leftOn: TODAY });
  };
  await openApp(page, { now: `${TODAY}T12:30`, seed });
  await expect(field(page, 'Calories')).toBeVisible();
};
const field = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const save = (page: Page) => page.getByRole('button', { name: 'Enregistrer' });
const shows = async (page: Page, ...values: string[]) => {
  for (const [i, name] of ['Calories', 'Protéines', 'Glucides', 'Lipides'].entries())
    await expect(field(page, name), name).toHaveValue(new RegExp(`^${values[i]!.replace(' ', '\\s?')}$`));
};

test('C1 sans cible : quatre champs vides, les glucides se remplissent, puis « Enregistrer » ramène à l’accueil', async ({ page }) => {
  await open(page);
  await shows(page, '', '', '', '');
  await expect(save(page)).toBeDisabled();
  await expect(page.getByText('fibres et alcool compris'), 'C6').toBeVisible();
  await checkScreen(page, 'cibles-vide');
  await field(page, 'Calories').fill('1961');
  await field(page, 'Protéines').fill('140');
  await expect(save(page)).toBeDisabled();
  await field(page, 'Lipides').pressSequentially('61');
  await shows(page, '1 961', '140', '213', '61');
  await save(page).click();
  await expect(page.getByRole('heading', { name: 'Cibles' })).toHaveCount(0);
});

test('C1 taper les mêmes glucides chiffre par chiffre laisse les calories ; les changer les recalcule', async ({ page }) => {
  await open(page, CUT);
  await shows(page, '1 961', '140', '213', '61');
  await expect(page.getByText('fibres et alcool compris'), 'C6').toBeVisible();
  await checkScreen(page, 'cibles-rempli');
  await field(page, 'Glucides').click();
  await field(page, 'Glucides').pressSequentially('213');
  await shows(page, '1 961', '140', '213', '61');
  await field(page, 'Glucides').fill('200');
  await shows(page, '1 909', '140', '200', '61');
  await field(page, 'Calories').fill('2000');
  await shows(page, '2 000', '140', '223', '61');
});

test('C2 protéines et lipides trop hauts : l’excès se dit, « Enregistrer » est grisé', async ({ page }) => {
  await open(page, CUT);
  await field(page, 'Protéines').fill('193');
  await field(page, 'Lipides').fill('144');
  await expect(page.getByText('107 kcal de trop : retire 27 g de protéines ou 12 g de lipides.')).toBeVisible();
  await expect(save(page)).toBeDisabled();
  await checkScreen(page, 'cibles-exces');
  await field(page, 'Lipides').fill('132');
  await expect(page.getByText('de trop')).toHaveCount(0);
  await expect(save(page)).toBeEnabled();
});

test('C4 D4 une saisie interrompue se retrouve ; enregistrée, elle vaut pour aujourd’hui et ne revient pas', async ({ page }) => {
  await open(page, CUT);
  await field(page, 'Calories').fill('2100');
  await page.waitForTimeout(500); // le temps de l'écrire
  await page.reload();
  await shows(page, '2 100', '140', '248', '61');
  await save(page).click();
  await expect(page.getByRole('heading', { name: 'Cibles' })).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.getByRole('button', { name: "Aujourd'hui" })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cibles' })).toHaveCount(0);
  await expect.poll(() => savedTargets(page)).toEqual([[YESTERDAY, 1961], [TODAY, 2100]]);
});

/** Lit la base que l'appli a rangée : l'écran, lui, ne montre que la cible du jour. */
async function savedTargets(page: Page): Promise<unknown[]> {
  const bytes = await page.evaluate(async () => {
    const done = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await done(indexedDB.open('kcalculator', 1));
    const file = await done<Uint8Array>(db.transaction('files').objectStore('files').get('base'));
    db.close();
    return Array.from(file);
  });
  let rows: { from_day: string; kcal: number }[] = [];
  await databaseFile(async (db) => {
    rows = await db.all('SELECT from_day, kcal FROM target_period ORDER BY from_day');
  }, Buffer.from(bytes));
  return rows.map(({ from_day, kcal }) => [from_day, kcal]);
}
