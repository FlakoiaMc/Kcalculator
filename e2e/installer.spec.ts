import { expect, test, type Page } from '@playwright/test';
import { openApp, plus } from './app.ts';
import { checkScreen } from './ecran.ts';

const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const SAFARI = `${PHONE} Version/26.1 Mobile/15E148 Safari/604.1`;
const OTHERS = {
  Chrome: `${PHONE} CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1`,
  Firefox: `${PHONE} FxiOS/146.0 Mobile/15E148 Safari/605.1.15`,
  Edge: `${PHONE} Version/26.0 EdgiOS/143.0.3650.75 Mobile/15E148 Safari/604.1`,
  Instagram: `${PHONE} Mobile/22H20 Instagram 408.0.0.29.70 (iPhone16,1; iOS 18_7; fr_FR; fr)`,
};

const title = (page: Page) => page.getByRole('heading', { name: 'Installe KCalculator' });

test.describe('dans Safari', () => {
  test.use({ userAgent: SAFARI, serviceWorkers: 'allow' });

  test('D10 Safari sur iPhone : trois gestes dessinés, et rien d’autre', async ({ page }) => {
    await openApp(page);
    await expect(title(page)).toBeVisible();
    const steps = page.getByRole('listitem');
    await expect(steps).toHaveCount(3);
    await expect(steps.nth(0)).toContainText('« Partager »');
    await expect(steps.nth(0)).toContainText('« ••• »');
    await expect(steps.nth(1)).toContainText("« Sur l'écran d'accueil »");
    await expect(steps.nth(2)).toContainText('« Ajouter »');
    await expect(steps.nth(2)).toContainText('« Ouvrir comme app web »');
    await expect(steps.locator('svg')).toHaveCount(3);
    await expect(page.getByRole('button')).toHaveCount(0);
    await checkScreen(page, 'installer-safari');
  });

  test('E1 E5 l’écran Installer est crème et en Manrope, même sur un iPhone en sombre', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await openApp(page);
    await expect(title(page)).toHaveCSS('font-size', /^28(\.\d+)?px$/);
    await expect(title(page)).toHaveCSS('font-weight', '800');
    await expect(page.getByRole('main')).toHaveCSS('background-color', 'rgb(250, 247, 242)');
    expect(await page.evaluate(async () => (await document.fonts.ready, [...document.fonts].map(({ family, status }) => `${family} ${status}`)))).toEqual([
      expect.stringMatching(/^"?Manrope"? loaded$/),
    ]);
  });

  test('D10 Safari sur iPhone : aucune base ouverte, rien d’écrit', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (request) => asked.push(request.url()));
    await openApp(page, { welcome: true }); // sans rien écrire d'avance
    await expect(title(page)).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(asked.filter((url) => /sqlite|worker|\.wasm/.test(url))).toEqual([]);
    const written = await page.evaluate(async () => {
      const files: string[] = [];
      for await (const name of (await navigator.storage.getDirectory()).keys()) files.push(name);
      const workers = await navigator.serviceWorker.getRegistrations();
      return [...files, ...Object.keys(localStorage), ...(await caches.keys()), ...(await indexedDB.databases()), ...workers.map(({ scope }) => scope)];
    });
    expect(written).toEqual([]);
  });

  test('D10 ouverte depuis l’écran d’accueil de l’iPhone, l’appli s’affiche', async ({ page, context }) => {
    await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await openApp(page);
    await expect(plus(page)).toBeVisible();
    await page.close();

    const next = await context.newPage();
    await next.addInitScript(() => {
      const ask = window.matchMedia.bind(window);
      window.matchMedia = (query) => (query === '(display-mode: standalone)' ? ({ matches: true } as MediaQueryList) : ask(query));
    });
    await openApp(next);
    await expect(plus(next)).toBeVisible();
  });
});

for (const [name, userAgent] of Object.entries(OTHERS))
  test.describe(`dans ${name}`, () => {
    test.use({ userAgent });
    test(`D10 ${name} sur iPhone : « Ouvre cette page dans Safari. »`, async ({ page }) => {
      await openApp(page);
      await expect(page.getByText('Ouvre cette page dans Safari.')).toBeVisible();
      await expect(page.getByText(page.url())).toBeVisible();
      await expect(page.getByRole('listitem')).toHaveCount(0);
      if (name === 'Chrome') await checkScreen(page, 'installer-autre');
    });
  });

test('E1 E2 partie 16 déjà ouverte ailleurs, ou arrêtée : les écrans de démarrage ont le crème et les textes de l’appli', async ({ page, context }) => {
  await openApp(page, { storage: 'opfs' });
  await expect(plus(page)).toBeVisible();
  const second = await context.newPage();
  const look = async (title: string, name: string) => {
    const heading = second.getByRole('heading', { name: title });
    await expect(heading).toBeVisible();
    await expect(heading).toHaveCSS('font-size', /^28(\.\d+)?px$/);
    await expect(second.getByRole('main')).toHaveCSS('background-color', 'rgb(250, 247, 242)');
    await checkScreen(second, name);
  };
  await second.goto('./');
  await look('KCalculator est déjà ouverte ailleurs.', 'demarrage-ailleurs');
  await page.close();
  await second.route('**/*.wasm', (route) => route.abort());
  await second.getByRole('button', { name: 'Réessayer' }).click();
  await look("KCalculator s'est arrêtée.", 'demarrage-arretee');
  await expect(second.getByText('Écran : Démarrage')).toBeVisible();
});

test('D10 ailleurs que sur un iPhone, l’appli s’ouvre dans le navigateur', async ({ page }) => {
  await openApp(page);
  await expect(plus(page)).toBeVisible();
});
