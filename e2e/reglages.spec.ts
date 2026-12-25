import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { CIQUAL_VERSION } from '../src/db/ciqual-version.ts';
import { saveTargets } from '../src/db/targets.ts';
import { openApp } from './app.ts';
import { month } from './decor.ts';
import { checkScreen } from './ecran.ts';

const now = '2026-12-24T12:30';
const ANSES = 'Anses. 2025. Ciqual French food composition table 2025. doi:10.5281/zenodo.17550133';
const WARNING = "Supprimer l'icône de KCalculator efface tes repas.";

const openSettings = async (page: Page) => {
  await page.getByRole('navigation', { name: 'Onglets' }).getByRole('button', { name: 'Réglages' }).click();
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
};
const row = (page: Page, name: RegExp) => page.getByRole('button', { name });

/** Le navigateur répond `answer` ; 'silent' : il ne répond jamais ; 'absent' : il ne connaît pas la question. */
async function browserStorage(page: Page, answer: boolean | 'silent' | 'absent'): Promise<() => number> {
  let asked = 0;
  await page.exposeFunction('countAsk', () => void asked++);
  await page.addInitScript((answer) => {
    const reply = () => (answer === 'silent' ? new Promise(() => {}) : Promise.resolve(answer));
    const persist = () => ((window as unknown as { countAsk: () => void }).countAsk(), reply());
    const absent = answer === 'absent';
    Object.defineProperty(StorageManager.prototype, 'persist', { value: absent ? undefined : persist });
    Object.defineProperty(StorageManager.prototype, 'persisted', { value: absent ? undefined : reply });
  }, answer);
  return () => asked;
}

test('Réglages avec cibles : les quatre nombres du jour, qui ouvrent Cibles, et la version', async ({ page }) => {
  await browserStorage(page, true);
  await openApp(page, { now, seed: (db) => saveTargets(db, { kcal: 1961, protein: 140, carbs: 213, fat: 61 }, '2026-12-23') });
  await openSettings(page);
  const targets = row(page, /^Cibles/);
  await expect(targets).toHaveText(/1\s961.*Protéines 140\sg.*Glucides 213\sg.*Lipides 61\sg/);
  const { version } = JSON.parse(await readFile('package.json', 'utf8')) as { version: string };
  await expect(page.getByRole('listitem').filter({ hasText: 'KCalculator' }).filter({ hasText: version })).toBeVisible();
  await expect(page.getByText('Stockage durable accordé'), 'rien à faire : replié').toHaveCount(0);
  await row(page, /^Stockage, durable/).click();
  await expect(page.getByText('Stockage durable accordé')).toBeVisible();
  await checkScreen(page, 'reglages-cibles');
  await targets.click();
  await expect(page.getByRole('textbox', { name: 'Calories' })).toHaveValue(/^1\s961$/);
});

test('Réglages sans cible : « À choisir » ouvre Cibles', async ({ page }) => {
  await browserStorage(page, false);
  await openApp(page, { now, seed: async () => {} });
  await openSettings(page);
  await expect(row(page, /^Cibles/)).toHaveText(/À choisir/);
  await expect(page.getByText('Stockage durable non accordé')).toBeVisible();
  await checkScreen(page, 'reglages-sans-cible');
  await row(page, /^Cibles/).click();
  await expect(page.getByRole('textbox', { name: 'Calories' })).toBeVisible();
});

test('C9 C10 Réglages : l’objectif mène à Setups, le corps à l’estimation, par une seule rangée', async ({ page }) => {
  await openApp(page, { now, seed: month });
  await openSettings(page);
  await checkScreen(page, 'reglages-plein');
  await expect(row(page, /^Cibles/), 'la cible, sans le sport du jour').toHaveText(/1\s961/);
  await expect(row(page, /^Mon objectif/)).toHaveText(/Sèche.*20\s% sous ta dépense/);
  await expect(row(page, /^Mon corps/)).toHaveText(/180\scm · 80,3\skg/);
  for (const [name, title] of [[/^Mon objectif/, 'Setups'], [/^Mon corps/, 'Estimation']] as const) {
    await row(page, name).click();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Retour' }).click();
  }
});

test('D9 le stockage durable se demande au premier lancement, et plus aux suivants', async ({ page }) => {
  const asked = await browserStorage(page, false);
  await openApp(page, { now, storage: 'indexeddb' });
  await openSettings(page);
  await expect(page.getByText('Stockage durable non accordé')).toBeVisible();
  await expect(page.getByText(WARNING)).toBeVisible();
  expect(asked()).toBe(1);
  await page.reload();
  await openSettings(page);
  await expect(page.getByText('Stockage durable non accordé')).toBeVisible();
  expect(asked()).toBe(1);
});

for (const answer of ['silent', 'absent'] as const)
  test(`D9 sans réponse du navigateur (${answer}), seul l'avertissement s'affiche`, async ({ page }) => {
    await browserStorage(page, answer);
    await openApp(page, { now, storage: 'indexeddb' });
    await openSettings(page);
    await row(page, /^Stockage/).click();
    await expect(page.getByText(WARNING)).toBeVisible();
    await expect(page.getByText('Stockage durable')).toHaveCount(0);
  });

test("D8 Sources porte les deux mentions ; ses liens s'ouvrent hors de l'appli", async ({ page, context }) => {
  await openApp(page, { now, seed: async () => {} });
  await openSettings(page);
  await row(page, /^Sources/).click();
  await expect(page.getByText(ANSES)).toBeVisible();
  await expect(page.getByText(`Empreinte de la table : ${CIQUAL_VERSION}`), 'A7').toBeVisible();
  await expect(page.getByRole('link', { name: 'Licence CC BY 4.0' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Licence ODbL' })).toBeVisible();
  for (const mention of ['TheMealDB', 'Ademe', 'Monash University', 'CC BY-SA']) await expect(page.getByText(mention).first()).toBeAttached();
  await checkScreen(page, 'sources');

  await context.route(/^https:/, (route) => route.fulfill({ contentType: 'text/html', body: '' }));
  for (const link of await page.getByRole('region', { name: 'Sources' }).locator('a[target=_blank]').all()) {
    const [outside] = await Promise.all([context.waitForEvent('page'), link.click()]);
    await expect(outside).toHaveURL(/^https:/);
    await outside.close();
  }
  await expect(page.getByText(ANSES)).toBeVisible();
});

test('D8 README.md porte les mêmes mentions', async () => {
  const readme = await readFile('README.md', 'utf8');
  for (const mention of [ANSES, 'CC BY 4.0', 'Open Food Facts', 'ODbL', 'CC BY-SA', 'TheMealDB', 'Ademe', 'Monash University', 'Manrope']) expect(readme).toContain(mention);
});
