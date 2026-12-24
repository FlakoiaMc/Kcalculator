import { expect, test, type Page } from '@playwright/test';
import type { Target } from '../src/core/types.ts';
import type { Db } from '../src/db/db.ts';
import type { Proposal } from '../src/db/setups.ts';
import { writeState } from '../src/db/state.ts';
import { saveTargets } from '../src/db/targets.ts';
import { databaseFile, openApp } from './app.ts';
import { checkScreen } from './ecran.ts';

const [YESTERDAY, TODAY] = ['2026-12-23', '2026-12-24'];
const CUT: Target = { kcal: 1961, protein: 140, carbs: 213, fat: 61 };

/** Un brouillon rouvre l'écran (D4) : l'essai ne dépend pas de l'accueil. `saved` : la cible d'hier. */
const open = async (page: Page, saved?: Target, value: unknown = null, more?: (db: Db) => Promise<void>, over: object[] = []) => {
  const seed = async (db: Db) => {
    if (saved) await saveTargets(db, saved, YESTERDAY);
    await more?.(db);
    const screens = [{ name: 'targets' }, ...over];
    const layers = screens.map((screen, i) => ({ id: i + 1, kind: 'screen', screen }));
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

test('C1 la tête suit la frappe : les calories en grand, et la part de chaque macro', async ({ page }) => {
  await open(page, CUT);
  const head = page.getByRole('group', { name: 'Ta cible' });
  await expect(head).toContainText(/1\s961/);
  const width = async (macro: string) => (await head.locator(`[data-part=${macro}]`).boundingBox())!.width;
  const before = await width('protein');
  await field(page, 'Protéines').fill('240');
  await expect.poll(() => width('protein')).toBeGreaterThan(before * 1.5);
  await field(page, 'Calories').fill('2100');
  await expect(head).toContainText(/2\s100/);
});

test('C9 sans cible, « Estimer mes calories » est au-dessus des champs', async ({ page }) => {
  await open(page);
  const estimate = page.getByRole('button', { name: 'Estimer mes calories' });
  expect((await estimate.boundingBox())!.y).toBeLessThan((await field(page, 'Calories').boundingBox())!.y);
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

/** Un métabolisme de base de 1 725 kcal : homme, 37 ans, 180 cm, 78 kg. */
const withBody = async (db: Db) => {
  await writeState(db, 'body', { sex: 'male', birth: '1989-06-01', height: 180, body_fat: null, formula: 'mifflin' });
  await db.run('INSERT INTO weighing (day, kg) VALUES (?, 78)', [YESTERDAY]);
};
const FLOOR = "1 700 kcal, c'est moins que ce que ton corps dépense au repos : 1 725 kcal.";

test('C17 une cible tapée sous le métabolisme de base l’explique, sans bloquer', async ({ page }) => {
  await open(page, CUT, null, withBody);
  await field(page, 'Calories').fill('1725');
  await expect(page.getByText('dépense au repos')).toHaveCount(0);
  await field(page, 'Calories').fill('1700');
  await expect(page.getByText(FLOOR)).toBeVisible();
  await expect(save(page)).toBeEnabled();
  await checkScreen(page, 'cibles-plancher');
});

test('C17 corps inconnu : la phrase ne se montre pas', async ({ page }) => {
  await open(page, CUT);
  await field(page, 'Calories').fill('900');
  await field(page, 'Lipides').fill('30');
  await expect(save(page)).toBeEnabled();
  await expect(page.getByText('dépense au repos')).toHaveCount(0);
});

test('C9 Cibles mène à Setups par la rangée « Setup », et à l’estimation', async ({ page }) => {
  await open(page, CUT);
  await page.getByRole('button', { name: /^Setup/ }).click();
  await expect(page.getByRole('heading', { name: 'Setups' })).toBeVisible();
  await page.getByRole('button', { name: 'Retour' }).click();
  await expect(page.getByRole('button', { name: /^Setup\s+Mes cibles$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Estimer mes calories' }).click();
  await expect(page.getByRole('heading', { name: 'Estimation' })).toBeVisible();
});

test('C18 « Ajuster » part des nombres proposés ; enregistrés, ils remplissent le setup et ferment l’estimation', async ({ page }) => {
  const proposed: Proposal = {
    target: { kcal: 2000, protein: 150, carbs: 200, fat: 67 },
    goal: 'cut',
    delta: -0.2,
    sport_mode: 'included',
    trace: { day: TODAY, kg: 78, bmr: 1725, nap: 1.45, dej: 2500, protein_per_kg: 2.4, fat_per_kg: 0.9, floor: false },
    setupId: null,
  };
  await open(page, CUT, null, withBody, [{ name: 'estimate', goal: 'cut', forNew: true }, { name: 'targets', proposed }]);
  await shows(page, '2 000', '150', '200', '67');
  await checkScreen(page, 'cibles-ajuster');
  await field(page, 'Calories').fill('2100');
  await save(page).click();
  await expect(page.getByRole('button', { name: /^Setup\s+Sèche$/ })).toBeVisible();
  await shows(page, '2 100', '150', '224', '67');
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
