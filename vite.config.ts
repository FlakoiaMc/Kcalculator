import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/kcalculator/',
  plugins: [react()],
  // Chaque agent ou essai en parallèle peut construire dans son dossier : DIST_DIR=dist-truc npm run build
  build: { outDir: process.env.DIST_DIR ?? 'dist', emptyOutDir: true, target: 'es2023' },
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
});
