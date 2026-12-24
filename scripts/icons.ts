/**
 * Dessine les icônes de public/icons/ avec le Chromium de Playwright. À relancer si le dessin change : npm run icons
 * Le K est un tracé, pas une lettre : le résultat ne dépend d'aucune police.
 */
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

/**
 * Un K de 272 sur 512 : un fût, un bras et une jambe de même graisse, coupés à l'horizontale en haut et en bas.
 * Centré à l'œil, entre le milieu de sa largeur et celui de son poids, qui est du côté du fût.
 */
const K = `
  <clipPath id="cap"><rect width="512" height="272" y="120"/></clipPath>
  <g clip-path="url(#cap)" stroke="#ff6b00" stroke-width="66">
    <path d="M169 100V412"/>
    <path d="M178 312 394 78"/>
    <path d="M244 226 390 432"/>
  </g>`;

/** `radius` : coins arrondis, quand rien d'autre ne découpe l'icône. `scale` : place laissée à un masque rond (maskable). */
const draw = (radius: number, scale: number) => `
  <body style="margin:0"><svg viewBox="0 0 512 512" style="display:block;width:100vw">
    <rect width="512" height="512" rx="${radius}" fill="#09090b"/>
    <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${K}</g>
  </svg>`;

const ICONS = [
  { name: 'apple-touch-icon', size: 180, radius: 0, scale: 1 }, // iOS arrondit lui-même, et peint le transparent en noir
  { name: 'icon-192', size: 192, radius: 114, scale: 1 },
  { name: 'icon-512', size: 512, radius: 114, scale: 1 },
  { name: 'icon-512-maskable', size: 512, radius: 0, scale: 0.88 },
];

await mkdir('public/icons', { recursive: true });
const browser = await chromium.launch();
for (const { name, size, radius, scale } of ICONS) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(draw(radius, scale));
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: radius > 0 });
  await page.close();
}
await browser.close();
