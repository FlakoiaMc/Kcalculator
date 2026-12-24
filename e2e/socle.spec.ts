import { readdir, readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './app.ts';

/** L'appli construite : ce qui part en ligne, ce qui marche sans réseau. */
const DIST = process.env.DIST_DIR ?? 'dist';
const TYPES: Record<string, string> = {
  ...{ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' },
  ...{ '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' },
};

/** Publie la construction sur un port libre, comme GitHub Pages : on peut y poser une nouvelle version, ou tout couper. */
async function publish() {
  const changed = new Map<string, string>();
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://localhost').pathname.replace('/kcalculator/', '') || 'index.html';
    try {
      const body = changed.get(path) ?? (await readFile(join(DIST, path)));
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((ready) => server.listen(0, 'localhost', ready));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}/kcalculator/`,
    /** Même appli, titre différent : une version de plus en ligne. */
    async update() {
      changed.set('index.html', (await readFile(join(DIST, 'index.html'), 'utf8')).replace(/<title>.*?</, '<title>Version 2<'));
      const worker = await readFile(join(DIST, 'sw.js'), 'utf8');
      changed.set('sw.js', worker.replace(/(url: ?"index\.html", ?revision: ?")\w+/, '$1version2'));
      expect(changed.get('sw.js')).not.toBe(worker);
    },
    cut() {
      server.close();
      server.closeAllConnections();
    },
  };
}

/** L'accueil est affiché, donc la base est ouverte. */
const add = (page: Page) => page.getByRole('button', { name: 'Ajouter', exact: true });
const shown = (page: Page) => expect(add(page)).toBeVisible();
const cached = (page: Page) => page.evaluate(async () => void (await navigator.serviceWorker.ready));

test.use({ serviceWorkers: 'allow' });

test('partie 15 l’appli s’ouvre sous /kcalculator/, sans rien chercher ailleurs ni rien dire à la console', async ({ page }) => {
  const hosts = new Set<string>();
  const said: string[] = [];
  page.on('request', (request) => hosts.add(new URL(request.url()).host));
  page.on('console', (message) => said.push(message.text()));
  page.on('pageerror', (error) => said.push(error.message));
  await page.goto('./');
  await expect(page).toHaveTitle('KCalculator');
  await shown(page);
  await cached(page);
  expect([...hosts]).toEqual([new URL(page.url()).host]);
  expect(said).toEqual([]);
});

test('partie 15 ouverte une fois, réseau coupé : rechargée ou rouverte, elle garde la saisie et cherche dans Ciqual (A9)', async ({ page, context }) => {
  const field = (page: Page) => page.getByLabel('Chercher un aliment');
  const first = (page: Page) => page.getByRole('listitem').first();
  const site = await publish();
  await page.goto(site.url);
  await cached(page);
  await add(page).click();
  await field(page).fill('œuf');
  await expect(first(page)).toHaveText(/^Oeuf cru.*140\skcal/);
  await page.waitForTimeout(500); // le temps d'écrire le brouillon (D4)

  site.cut();
  await page.reload();
  await expect(field(page)).toHaveValue('œuf');
  await expect(first(page)).toHaveText(/^Oeuf cru/);
  await page.close();
  const next = await context.newPage();
  await next.goto(site.url);
  await expect(field(next)).toHaveValue('œuf');
  await field(next).fill('comté');
  await expect(first(next)).toHaveText(/^Comté/);
});

test('D11 une nouvelle version s’installe derrière et attend : l’appli ne se recharge jamais seule', async ({ page, context }) => {
  const site = await publish();
  await page.goto(site.url);
  await cached(page);
  await page.reload();
  await shown(page);
  await page.evaluate(() => Object.assign(window, { before: true }));

  await site.update();
  await page.evaluate(async () => void (await (await navigator.serviceWorker.ready).update()));
  await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(true);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => 'before' in window)).toBe(true);
  await page.reload();
  await expect(page).toHaveTitle('KCalculator');

  // Appli fermée puis rouverte : la nouvelle version est là.
  await page.close();
  await expect(async () => {
    const next = await context.newPage();
    await next.goto(site.url);
    const title = await next.title();
    await next.close();
    expect(title).toBe('Version 2');
  }).toPass();
  site.cut();
});

test('A7 première ouverture : l’accueil s’affiche sans attendre Ciqual, qui arrive derrière', async ({ page, context }) => {
  let cut = () => {};
  const offline = new Promise<void>((resolve) => (cut = resolve));
  await page.route('**/ciqual.sqlite', async (route) => {
    await offline;
    await route.abort('internetdisconnected');
  });
  await openApp(page);
  await add(page).click();
  await expect(page.getByText("La base d'aliments se prépare.")).toBeVisible();

  // Réseau coupé pendant la copie : elle reprend à son retour.
  await context.setOffline(true);
  cut();
  await expect(page.getByText("La base d'aliments se chargera dès que tu auras du réseau.")).toBeVisible();
  await page.unrouteAll();
  await context.setOffline(false);
  await expect(page.getByText("La base d'aliments")).toHaveCount(0);
});

test('règle 6 Ciqual n’arrive pas, alors que le téléphone se croit en ligne : ça se dit, puis ça se réessaie seul', async ({ page }) => {
  await page.route('**/ciqual.sqlite', (route) => route.fulfill({ status: 503 }));
  await openApp(page, { now: '2026-12-24T12:30' });
  await add(page).click();
  await expect(page.getByText("La base d'aliments se chargera dès que tu auras du réseau.")).toBeVisible();
  await expect(page.getByText('Quelque chose n’a pas marché')).toHaveCount(0);
  await page.unrouteAll();
  await page.clock.runFor(20_000);
  await expect(page.getByText("La base d'aliments")).toHaveCount(0);
});

test('partie 16 une erreur que personne n’attrape donne un texte à copier', async ({ page }) => {
  await openApp(page);
  await shown(page);
  await page.evaluate(() => void Promise.reject(new Error('promesse perdue')));
  await expect(page.getByText('Écran : Accueil')).toContainText('Message : promesse perdue');
});

test('partie 6 manifeste en français, plein écran, icônes aux tailles annoncées', async ({ page }) => {
  await page.goto('./');
  const found = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]')!;
    const manifest = await (await fetch(link.href)).json();
    const size = async (src: string) => {
      const image = new Image();
      image.src = new URL(src, link.href).href;
      await image.decode();
      return `${image.width}x${image.height}`;
    };
    const icons = await Promise.all(manifest.icons.map((icon: { src: string; sizes: string }) => size(icon.src)));
    const apple = document.querySelector<HTMLLinkElement>('link[rel=apple-touch-icon]')!;
    return { manifest, icons, apple: await size(apple.href), viewport: document.querySelector<HTMLMetaElement>('meta[name=viewport]')!.content };
  });
  expect(found.manifest).toMatchObject({ name: 'KCalculator', lang: 'fr', display: 'standalone', start_url: '/kcalculator/', scope: '/kcalculator/' });
  expect(found.icons).toEqual(found.manifest.icons.map((icon: { sizes: string }) => icon.sizes));
  expect(found.manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(true);
  expect(found.apple).toBe('180x180');
  expect(found.viewport).toContain('viewport-fit=cover');
});

test('partie 15 la construction : tout en cache, moins de 20 Mo par fichier, ni banc ni galerie', async () => {
  const files = (await readdir(DIST, { recursive: true, withFileTypes: true }))
    .filter((file) => file.isFile())
    .map((file) => join(file.parentPath, file.name).slice(DIST.length + 1).replaceAll('\\', '/'));
  const worker = await readFile(join(DIST, 'sw.js'), 'utf8');
  const pages = files.filter((file) => file.endsWith('.html'));
  expect(pages).toEqual(['index.html']);
  for (const file of files) {
    expect((await stat(join(DIST, file))).size, file).toBeLessThan(20 * 1024 * 1024);
    if (!/^(sw|workbox-\w+)\.js$|^produits_fr\.sqlite$/.test(file)) expect(worker, `${file} n’est pas en cache`).toContain(`"${file}"`);
  }
});
