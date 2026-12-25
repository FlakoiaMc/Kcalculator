import { expect, test as base, type Page } from '@playwright/test';
import { capture, openApp, plus } from './app.ts';
import { film } from './codes.ts';
import { checkScreen } from './ecran.ts';
import { simulateOff } from './off.ts';

/** Une caméra simulée filme un code à 13 chiffres, puis rien, puis un code à 8 chiffres. À part : elle se règle au lancement du navigateur. */
const [SKYR, BAR] = ['3017620422003', '20123451'];
const test = base.extend<object, object>({
  launchOptions: [
    async ({}, use, { parallelIndex }) => {
      const path = `.captures/camera-${parallelIndex}.y4m`;
      await film(path, [[SKYR, 1.6], [null, 1.6], [BAR, 4]]);
      const fake = ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${path}`];
      await use({ args: ['--use-fake-ui-for-media-stream', ...fake] });
    },
    { scope: 'worker' },
  ],
});

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true });
const card = (page: Page) => page.getByRole('dialog', { name: 'Produit' });
const filming = (page: Page) => page.locator('video').evaluate((video: HTMLVideoElement) => !!video.srcObject);

async function openScanner(page: Page) {
  await simulateOff(page, { [SKYR]: 'Skyr nature', [BAR]: 'Barre céréales' });
  await openApp(page, { now: '2026-12-24T12:30', seed: async () => {} });
  await plus(page).click();
  await button(page, 'Code-barres').click();
}

test('P1 un code vu par la caméra se lit sans déclencher ; trois gestes depuis l’accueil', async ({ page }) => {
  await openScanner(page);
  await page.waitForFunction(() => document.body.innerText.includes('Code lu.')); // le cadre en sauge, un instant
  await expect(card(page)).toContainText('Skyr nature');
  await expect(card(page)).toContainText('Marque test');
  await expect.poll(() => filming(page)).toBe(false);
  await checkScreen(page, 'scanner-fiche');
  await card(page).getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByRole('button', { name: /^Skyr nature/ })).toBeVisible();
  await expect(plus(page)).toBeVisible();
});

test('E3 le cadre qui a lu passe en sauge', async ({ page }) => {
  await openScanner(page);
  // Un instant, avant que la fiche ne monte : la page le guette elle-même, à chaque image.
  const sage = 'rgb(159, 174, 94)';
  await page.waitForFunction((sage) => getComputedStyle(document.querySelector('svg[viewBox="0 0 300 200"]')!).stroke === sage, sage);
  await expect(card(page)).toContainText('Skyr nature');
});

test('P1 « Et un autre » garde la caméra et la même entrée, sans relire le produit resté devant', async ({ page }) => {
  await openScanner(page);
  await expect(card(page)).toContainText('Skyr nature');
  await button(page, 'Et un autre').click();
  await expect(page.getByText('Ajouté : Skyr nature')).toBeVisible();
  await expect.poll(() => filming(page)).toBe(true);
  await expect(card(page)).toContainText('Barre céréales');
  await card(page).getByRole('button', { name: 'Ajouter' }).click();
  await expect(page.getByRole('button', { name: /^Skyr nature, barre céréales/ })).toHaveCount(1);
});

test('P1 la caméra s’arrête quand l’appli passe derrière, et repart au retour', async ({ page }) => {
  await openScanner(page);
  await expect(card(page)).toBeVisible();
  await card(page).getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => filming(page)).toBe(true);
  await capture(page, 'scanner-ouvert'); // pas checkScreen : le film montre bientôt un autre code
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => filming(page)).toBe(false);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => filming(page)).toBe(true);
});
