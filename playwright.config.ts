import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { defineConfig } from '@playwright/test';

// L'heure d'un essai s'écrit à l'heure de l'appli, quel que soit le fuseau de la machine.
process.env.TZ = 'Europe/Paris';

// DIST_DIR et E2E_PORT permettent de lancer des essais en parallèle sans se gêner.
const port = Number(process.env.E2E_PORT ?? 4173);
const dist = process.env.DIST_DIR ?? 'dist';
// Par son paquet et non par un chemin : la suite se joue aussi depuis une copie du dépôt rangée dans .cache/.
const vite = `node "${join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js')}"`;

/** La machine de GitHub a deux cœurs : moins d'essais à la fois, et plus de patience. */
const github = !!process.env.CI;

/** L'appli construite. */
const app = `http://localhost:${port}/Kcalculator/`;
/** Les pages jamais publiées, servies par Vite en développement, sur un port loin de ceux des autres essais. */
const devPort = port + 2000;
const dev = `http://localhost:${devPort}/Kcalculator/`;
const bench = `${dev}e2e/banc/`;
const gallery = `${dev}src/ui/gallery/`;

const PLATFORM = /(plateforme|\.banc)\.spec\.ts$/;
const KIT = /[\\/]kit\.spec\.ts$/; // et non accueil.webkit.spec.ts
const WEBKIT = /\.webkit\.spec\.ts$/;

/** En français : sans cette option, un champ d'heure de Chromium dit « 07:30 PM » dans les captures, malgré `locale`. */
const chromium = { browserName: 'chromium' as const, launchOptions: { args: ['--lang=fr-FR'] } };
/** Sur Windows, le WebKit de Playwright va dix fois moins vite que Chromium : le même geste, plus de patience. */
const webkit = { browserName: 'webkit' as const, actionTimeout: 20_000 };
const patient = { timeout: 90_000 };

export default defineConfig({
  testDir: 'e2e',
  outputDir: `test-results-${port}`,
  fullyParallel: true,
  workers: github ? 2 : 6, // sur 12 cœurs : au-delà, plus rien à gagner
  forbidOnly: github,
  reporter: [['list']],
  timeout: github ? 90_000 : 30_000,
  expect: { timeout: github ? 20_000 : 8_000 }, // WebKit sur une machine chargée
  use: {
    baseURL: app,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    // Le cache hors ligne ne s'installe que dans les essais qui l'éprouvent : ailleurs, il coûte 5 Mo et cache des appels à page.route.
    serviceWorkers: 'block',
    actionTimeout: github ? 20_000 : 6_000, // un bouton introuvable se dit tout de suite
    // Une trace coûte un quart du temps. Ici, un essai se relance avec --trace on ; en CI, elle est tout ce qui reste.
    trace: github ? 'retain-on-failure' : 'off',
  },
  // npm run essai -- … --webkit : les essais voulus, dans le moteur d'iOS.
  projects: process.env.E2E_WEBKIT ? [{ name: 'webkit', use: webkit, ...patient }] : [
    { name: 'chromium', use: chromium, testIgnore: [WEBKIT, PLATFORM, KIT] },
    // WebKit pour l'affichage (PRD, partie 17), et pour ce qui tient au navigateur : socle et base.
    // Dans WebKit, une page tenue par un service worker échappe à page.route : un appel simulé partirait sur le réseau.
    { name: 'webkit', use: webkit, ...patient, testMatch: [WEBKIT, /socle\.spec\.ts$/] },
    { name: 'banc-chromium', use: { ...chromium, baseURL: bench }, testMatch: PLATFORM },
    { name: 'banc-webkit', use: { ...webkit, baseURL: bench }, ...patient, testMatch: PLATFORM },
    { name: 'galerie', use: { ...chromium, baseURL: gallery }, testMatch: KIT },
    {
      name: 'galerie-webkit',
      use: { ...webkit, baseURL: gallery },
      ...patient,
      testMatch: KIT,
      grepInvert: /rangée|jours|glisser|en haut de sa liste/, // le doigt qui glisse se simule dans Chromium seul
    },
  ],
  // Avec E2E_PORT, Vite prend un cache à part : un `npm run dev` ouvert à côté ne gêne pas les essais.
  webServer: [
    { command: `${vite} preview --port ${port} --strictPort --outDir ${dist}`, url: app, timeout: 30_000, env: { E2E_PORT: `${port}` } },
    { command: `${vite} --port ${devPort} --strictPort`, url: bench, timeout: 30_000, env: { E2E_PORT: `${port}` } },
  ],
});
