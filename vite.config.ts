import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const testing = process.env.E2E_PORT;

export default defineConfig({
  base: '/Kcalculator/',
  plugins: [
    react(),
    VitePWA({
      // Une nouvelle version attend que l'appli soit fermée, ou que l'utilisateur dise oui : jamais de rechargement seul (D11).
      registerType: 'prompt',
      injectRegister: false, // src/main.tsx s'en charge
      includeManifestIcons: false, // déjà dans globPatterns
      manifest: {
        id: '/Kcalculator/',
        name: 'KCalculator',
        short_name: 'KCalculator',
        description: 'Calories et macros du jour, sans réseau ni compte.',
        lang: 'fr',
        display: 'standalone',
        background_color: '#FAF7F2',
        theme_color: '#FAF7F2',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Le pack de produits (étape 7) n'est pas ici : il se télécharge après la première ouverture.
        globPatterns: ['**/*.{html,js,css,wasm,png,webp,txt,woff2}', 'ciqual.sqlite', 'recettes.json'],
        maximumFileSizeToCacheInBytes: 20 * 1024 * 1024,
        // Dès la toute première ouverture, sans relance : le scanner se charge à la demande, et le réseau a pu tomber entre-temps.
        clientsClaim: true,
      },
    }),
  ],
  // Essais en parallèle : chacun son dossier de construction (DIST_DIR) et son cache (E2E_PORT).
  cacheDir: `node_modules/.vite-${testing ?? 'dev'}`,
  build: { outDir: process.env.DIST_DIR ?? 'dist', emptyOutDir: true, target: 'es2023' },
  worker: { format: 'es' },
  optimizeDeps: { entries: ['index.html', 'e2e/banc/*.html', 'src/ui/gallery/index.html'], exclude: ['@sqlite.org/sqlite-wasm'] },
  // Un fichier modifié pendant un essai ne recharge pas sa page, et les erreurs provoquées exprès ne salissent pas la sortie.
  // fs.strict : jouées depuis une copie du dépôt (npm run verif), les pages lisent les bibliothèques du dossier parent.
  server: testing ? { hmr: false, watch: null, forwardConsole: false, fs: { strict: false } } : {},
});
