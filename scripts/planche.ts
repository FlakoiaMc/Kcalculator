/**
 * Assemble des captures pour les regarder d'un coup : `npm run planche -- accueil entree`
 * prend .captures/accueil*.png et .captures/entree*.png, et écrit .captures/planche-accueil-1.png, -2.png…
 */
import { readdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const FOLDER = '.captures';
const PER_ROW = 6;
const PER_SHEET = 12;

const starts = process.argv.slice(2);
const files = readdirSync(FOLDER)
  .filter((file) => file.endsWith('.png') && !file.startsWith('planche-') && starts.some((start) => file.startsWith(start)))
  .sort();
if (!files.length) throw new Error(`Aucune capture ne commence par : ${starts.join(', ') || '(aucun motif)'}`);

const picture = (file: string) => `
  <figure><figcaption>${file.replace('.png', '')}</figcaption>
  <img src="data:image/png;base64,${readFileSync(`${FOLDER}/${file}`).toString('base64')}"></figure>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 800 } });
for (let i = 0; i < files.length; i += PER_SHEET) {
  await page.setContent(`
    <style>
      body { margin: 0; padding: 12px; background: #888; font: 13px system-ui; display: grid; gap: 12px; align-items: start;
             grid-template-columns: repeat(${PER_ROW}, 1fr); }
      figure { margin: 0; } figcaption { padding-bottom: 4px; overflow-wrap: anywhere; } img { width: 100%; display: block; }
    </style>${files.slice(i, i + PER_SHEET).map(picture).join('')}`);
  const path = `${FOLDER}/planche-${starts[0]}-${i / PER_SHEET + 1}.png`;
  await page.screenshot({ path, fullPage: true });
  console.log(path);
}
await browser.close();
