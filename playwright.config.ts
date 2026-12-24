import { defineConfig } from '@playwright/test';

// DIST_DIR et E2E_PORT permettent de lancer des essais en parallèle sans se gêner.
const port = Number(process.env.E2E_PORT ?? 4173);
const dist = process.env.DIST_DIR ?? 'dist';
const url = `http://localhost:${port}/kcalculator/`;

export default defineConfig({
  testDir: 'e2e',
  outputDir: `test-results-${port}`,
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 4),
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  timeout: 30_000,
  expect: { timeout: 5_000 },
  use: {
    baseURL: url,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' }, testIgnore: /\.webkit\.spec\.ts$/ },
    // WebKit pour l'affichage seulement (PRD, partie 17).
    { name: 'webkit', use: { browserName: 'webkit' }, testMatch: /\.webkit\.spec\.ts$/ },
  ],
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --port ${port} --strictPort --outDir ${dist}`,
    url,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
