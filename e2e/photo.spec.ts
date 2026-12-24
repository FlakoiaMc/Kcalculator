import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';
import { fakeClaude, meal } from './claude.ts';
import { checkScreen } from './ecran.ts';

/** Photo et phrase depuis la feuille d'ajout. Ce que l'analyse en fait se prouve ailleurs. */
const now = '2026-12-24T12:30';
const seed = async () => {};
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const field = (page: Page) => page.getByLabel('Chercher un aliment');
const NO_KEY = 'Ajoute ta clé pour analyser une photo ou une phrase.';

/** Une photo dessinée dans la page. */
async function drawn(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [1600, 1200];
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#c84';
    pen.fillRect(200, 200, 900, 700);
    return canvas.toDataURL('image/jpeg').split(',')[1]!;
  });
  return { name: 'repas.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}
/** Toucher le bouton, déclencher, « Utiliser la photo ». Rend le champ que le bouton a ouvert. */
async function shoot(page: Page, name: string) {
  const photo = await drawn(page);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()]);
  const capture = await chooser.element().getAttribute('capture');
  await chooser.setFiles(photo);
  return capture;
}

test('I5 une photo en quatre gestes : son entrée au journal, à l’heure du moment', async ({ page }) => {
  const calls = await fakeClaude(page, () => meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }));
  await openApp(page, { now, seed });
  await button(page, 'Ajouter').click();
  await expect(button(page, 'Étiquette')).toBeVisible();
  await checkScreen(page, 'saisie-facons');
  expect(await shoot(page, 'Photo')).toBe('environment');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText(/12:3\d/)).toBeVisible();
  await expect.poll(() => calls.filter(({ usage }) => usage === 'analyse').length).toBe(1);
  expect(calls[0]!.photo).toBeGreaterThan(0);
});

test('I5 le texte déjà tapé part comme note, avec une photo de la photothèque', async ({ page }) => {
  const calls = await fakeClaude(page, () => meal({ nom: 'riz blanc', etat: 'cuit', grammes: 150 }));
  await openApp(page, { now, seed });
  await button(page, 'Ajouter').click();
  await field(page).fill('sans la sauce');
  expect(await shoot(page, 'Photothèque')).toBeNull();
  await expect.poll(() => calls[0]?.text).toContain('sans la sauce');
  expect(calls[0]!.photo).toBeGreaterThan(0);
  await button(page, 'Ajouter').click();
  await expect(field(page)).toHaveValue('');
});

test('I4 une phrase en deux gestes : dès trois lettres, une entrée à son nom', async ({ page }) => {
  const calls = await fakeClaude(page, () => new Promise(() => {}));
  await openApp(page, { now, seed });
  await button(page, 'Ajouter').click();
  await field(page).fill('bl');
  await expect(button(page, 'Créer “bl”')).toBeVisible();
  await expect(button(page, "Détailler avec l'IA")).toHaveCount(0);
  await field(page).fill('plat de mamie');
  await expect(button(page, "Détailler avec l'IA")).toBeVisible();
  await checkScreen(page, 'saisie-phrase');
  await button(page, "Détailler avec l'IA").dblclick();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByText('plat de mamie')).toHaveCount(1);
  await expect.poll(() => calls.length).toBe(1);
  expect(calls[0]!.text).toContain('plat de mamie');
});

test('I4 I5 sans clé, la phrase et Réglages ; rien n’est mis en attente', async ({ page }) => {
  await fakeClaude(page, () => meal(), { key: null });
  await openApp(page, { now, seed });
  await button(page, 'Ajouter').click();
  for (const name of ['Photo', 'Photothèque', 'Étiquette']) {
    await button(page, name).click();
    await expect(page.getByText(NO_KEY)).toBeVisible();
    await page.goBack();
    await expect(page.getByText(NO_KEY)).toBeHidden();
  }
  await field(page).fill('blanquette');
  await button(page, "Détailler avec l'IA").click();
  await checkScreen(page, 'saisie-sans-cle');
  await button(page, 'Ouvrir Réglages').click();
  await expect(page.getByRole('heading', { name: 'Réglages' })).toBeVisible();
  await button(page, 'Accueil').click();
  await expect(page.getByText('Rien noté.')).toBeVisible();
});
