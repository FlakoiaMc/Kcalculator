import { expect, test, type Page } from '@playwright/test';
import type { Db } from '../src/db/db.ts';
import { openApp } from './app.ts';
import { fakeClaude, meal, type ClaudeCall } from './claude.ts';
import { month } from './decor.ts';
import { checkScreen } from './ecran.ts';

/** La seconde lecture d'une photo (I18) et les réglages de Claude (I17), par l'écran. */
const now = '2026-12-24T12:30';
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const total = (page: Page) => page.getByRole('group', { name: "Total de l'entrée" });
const usages = (calls: ClaudeCall[]) => calls.map(({ usage }) => usage);
const settings = (page: Page) => button(page, 'Réglages').click();

/** Toucher « Photothèque » et choisir une assiette dessinée dans la page. */
async function shoot(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1200, 900];
    const pen = canvas.getContext('2d')!;
    const disc = (x: number, y: number, r: number, color: string) => {
      pen.fillStyle = color;
      pen.beginPath();
      pen.arc(x, y, r, 0, 7);
      pen.fill();
    };
    pen.fillStyle = '#8a6a4f';
    pen.fillRect(0, 0, 1200, 900);
    disc(600, 450, 390, '#fffdf8');
    disc(500, 420, 150, '#f3e3b3');
    disc(720, 500, 130, '#c8823a');
    return canvas.toDataURL('image/jpeg').split(',')[1]!;
  });
  await button(page, 'Ajouter').click();
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, 'Photothèque').click()]);
  await chooser.setFiles({ name: 'repas.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') });
}

const FIRST = { ...meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }, { nom: 'tomate', etat: 'cru', grammes: 80 }), nom_entree: 'Riz tomate' };
const SECOND = {
  ...meal({ nom: 'riz blanc', etat: 'cuit', grammes: 200, ligne: 1 }, { nom: 'huile d’olive', grammes: 10, origine: 'supposee' }),
  nom_entree: 'Riz à l’huile d’olive',
};
/** Deux lectures qui s'arrêtent quand l'essai le veut. */
function gates() {
  let [look, verify] = [() => {}, () => {}];
  const [looked, verified] = [new Promise<void>((done) => (look = done)), new Promise<void>((done) => (verify = done))];
  return { look: () => look(), verify: () => verify(), looked, verified };
}

test('I18 la carte dit où en est Claude, puis l’entrée se remplit une fois, sous le nom du plat', async ({ page }) => {
  const gate = gates();
  const calls = await fakeClaude(
    page,
    async ({ usage }) => (usage === 'relecture' ? (await gate.verified, SECOND) : usage === 'analyse' ? (await gate.looked, FIRST) : { choix: [{ ligne: 1, candidat: 1 }, { ligne: 2, candidat: 1 }] }),
    { check: true },
  );
  await openApp(page, { now, seed: month });
  await shoot(page);
  await expect(page.getByText('Claude regarde la photo…')).toBeVisible();
  gate.look();
  await expect(page.getByText('Claude vérifie…')).toBeVisible();
  await page.getByText('Claude vérifie…').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await checkScreen(page, 'deux-lectures-1-carte');
  await button(page, /Claude vérifie…/).click();
  await expect(page.getByRole('status').filter({ hasText: 'Claude vérifie…' })).toBeVisible();
  await checkScreen(page, 'deux-lectures-2-attente');
  gate.verify();
  await expect(page.getByLabel('Nom')).toHaveValue('Riz à l’huile d’olive');
  await expect(button(page, /^Riz blanc, cuit/)).toBeVisible();
  await expect(button(page, /^Huile d'olive/)).toBeVisible();
  await expect(button(page, /^Tomate/)).toHaveCount(0);
  const check = calls.find(({ usage }) => usage === 'relecture')!;
  expect(check.photo).toBe(calls[0]!.photo);
  expect(check.text).toMatch(/^1\. riz blanc ;.*aliment de la base : Riz blanc, cuit/m);
  expect(check.text).not.toMatch(/kcal|calorie/i);
});

test('I18 « Vérifié par Claude » à côté du « ≈ », jusqu’à « C’est bon »', async ({ page }) => {
  await fakeClaude(page, ({ usage }) => (usage === 'relecture' ? SECOND : usage === 'analyse' ? FIRST : { choix: [] }), { check: true });
  await openApp(page, { now, seed: async () => {} });
  await shoot(page);
  await button(page, /^Riz à l’huile d’olive/).click();
  await expect(total(page).getByLabel('environ')).toBeVisible();
  await expect(total(page).getByText('Vérifié par Claude')).toHaveCount(1);
  await checkScreen(page, 'deux-lectures-3-remplie');
  await button(page, "C'est bon").click();
  await expect(page.getByText('Vérifié par Claude')).toHaveCount(0);
});

test('I18 la relecture refuse : la première lecture remplit l’entrée, sans se dire vérifiée', async ({ page }) => {
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'relecture' ? { raw: { stop_reason: 'refusal', content: [] } } : usage === 'analyse' ? FIRST : { choix: [] }), { check: true });
  await openApp(page, { now, seed: async () => {} });
  await shoot(page);
  await button(page, /^Riz tomate/).click();
  await expect(button(page, /^Riz blanc, cuit/)).toBeVisible();
  await expect(button(page, /^Tomate/)).toBeVisible();
  await expect(page.getByText('Vérifié par Claude')).toHaveCount(0);
  expect(usages(calls).filter((usage) => usage !== 'choix')).toEqual(['analyse', 'relecture']);
});

test('I18 réseau perdu entre les deux lectures : elle attend, et reprend à la relecture', async ({ page, context }) => {
  const gate = gates();
  const calls = await fakeClaude(page, async ({ usage }) => (usage === 'relecture' ? (await gate.verified, SECOND) : usage === 'analyse' ? FIRST : { choix: [] }), { check: true });
  await openApp(page, { now, seed: async () => {} });
  await shoot(page);
  await expect(page.getByText('Claude vérifie…')).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText('En attente du réseau')).toBeVisible();
  gate.verify();
  await context.setOffline(false);
  await expect(button(page, /^Riz à l’huile d’olive/)).toBeVisible();
  expect(usages(calls).filter((usage) => usage === 'analyse')).toHaveLength(1);
});

test('I17 I18 Réglages, « Claude » : deux options allumées, retenues ; éteinte, une photo ne se lit qu’une fois', async ({ page }) => {
  const calls = await fakeClaude(page, ({ usage }) => (usage === 'choix' ? { choix: [] } : FIRST), { check: true });
  await openApp(page, { now, seed: async (_: Db) => {} });
  await settings(page);
  const claude = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Claude', exact: true }) });
  const option = (name: string) => claude.getByRole('switch', { name });
  await expect(option('Améliorer la dictée avec Claude')).toBeChecked();
  await expect(option('Vérifier chaque photo')).toBeChecked();
  await expect(claude.getByText('Deux lectures au lieu d\'une\u00a0: plus juste, deux fois plus cher.')).toBeVisible();
  await expect(claude.getByLabel('Photo et étiquette').getByRole('option')).toHaveText(['Opus 5.6', 'Sonnet 5.6', 'Haiku 5.5']);
  await claude.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await checkScreen(page, 'deux-lectures-4-cle');
  await option('Améliorer la dictée avec Claude').evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await option('Améliorer la dictée avec Claude').click();
  await option('Vérifier chaque photo').click();
  await checkScreen(page, 'deux-lectures-5-options');
  await button(page, 'Accueil').click();
  await settings(page);
  await expect(option('Améliorer la dictée avec Claude')).not.toBeChecked();
  await expect(option('Vérifier chaque photo')).not.toBeChecked();
  await button(page, 'Accueil').click();
  await shoot(page);
  await expect(button(page, /^Riz tomate/)).toBeVisible();
  expect(usages(calls).filter((usage) => usage !== 'choix')).toEqual(['analyse']);
});
