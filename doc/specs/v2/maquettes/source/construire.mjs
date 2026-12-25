// Construit les maquettes de la V2 : node doc/specs/v2/maquettes/source/construire.mjs [--captures] [motif]
//   ../ecrans/*.html     un écran par fichier, cliquable, à ouvrir dans un navigateur
//   ../jetons.css, .json les codes du design, prêts pour l'appli
//   ../captures/*.webp   sa photo en 780 × 1688, avec --captures (Playwright du dépôt), contrôlée comme un écran de l'appli
//   ../planche-*.webp    tout d'un coup d'œil, avec --captures et sans motif
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clair } from './kit.mjs';
import * as J from './jour.mjs';
import * as Rc from './recettes.mjs';
import * as An from './analyse.mjs';
import { css, JETONS } from './jetons.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = join(ICI, '..');

/** fichier, titre, rangée du canevas, dessin, thème, taille. */
export const ECRANS = [
  ['Main', 'Accueil', 'jour', J.accueil],
  ['Accueil-reperes', 'Accueil, seconde page', 'jour', J.accueilReperes],
  ['Accueil-journal', 'Journal : matin, midi, soir', 'jour', J.journal],
  ['Ajouter', 'Ajouter', 'jour', J.ajouter],
  ['Ajouter-plat', 'Ajouter un plat', 'jour', J.ajouterPlat],
  ['Journal-soir', 'Journal : la moussaka, une ligne', 'jour', J.journalPlein],
  ['Repas', 'Repas ouvert', 'jour', J.repas],
  ['Repas-aliments', 'Repas ouvert : ses aliments', 'jour', J.repasAliments],
  ['Tel-quel', 'Plat non décomposable', 'jour', J.telQuel],
  ['Jauge-reste', 'Jauge : ce qui reste est vide', 'jauge', J.jaugeReste, clair, 390, 330],
  ['Jauge-soir', 'Jauge : soir noté', 'jauge', J.jaugeSoir, clair, 390, 330],
  ['Jauge-trop', 'Jauge : budget dépassé', 'jauge', J.jaugeTrop, clair, 390, 330],
  ['Accueil-depasse', 'Accueil, budget dépassé', 'depasse', J.accueilDepasse],
  ['Journal-depasse', 'Journal, budget dépassé', 'depasse', J.journalDepasse],
  ['Recettes', 'Recettes', 'recettes', Rc.recettes],
  ['Recettes-envies', 'Recettes : les envies', 'recettes', Rc.envies],
  ['Filtres', 'Filtres', 'recettes', Rc.filtres],
  ['Recherche', 'Résultats', 'recettes', Rc.rechercher],
  ['Recette', 'Fiche recette', 'recettes', Rc.recette],
  ['Recette-adaptee', 'Fiche recette, version low FODMAP', 'recettes', Rc.recetteAdaptee],
  ['LowFODMAP', 'Contrôle low FODMAP', 'recettes', Rc.lowFodmap],
  ['Frigo', 'Frigo : la photo', 'frigo', Rc.frigo],
  ['Frigo-contenu', 'Frigo : contenu et placards', 'frigo', Rc.frigoContenu],
  ['Frigo-recettes', 'Frigo : recettes possibles', 'frigo', Rc.frigoRecettes],
  ['Analyse', 'Analyse', 'analyse', An.analyse],
  ['Analyse-reperes', 'Analyse : repères et pistes', 'analyse', An.reperes],
  ['Palette', 'Palette et composants', 'palette', An.palette, clair, 860, 844],
].map(([fichier, titre, rangee, dessin, theme = clair, w = 390, h = 844]) => ({ fichier, titre, rangee, dessin, theme, w, h }));

const POLICE = 'https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&amp;display=swap';
/** En page simple, les liens entre écrans visent les fichiers .html voisins. */
export const page = ({ titre, dessin, theme, w }) => `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${titre}</title>
<link rel="stylesheet" href="${POLICE}">
<style>body{margin:0;background:${theme.bg}}#root{width:${w}px;margin:0 auto}::placeholder{color:${theme.ink2};opacity:1}</style>
</head>
<body>
<div id="root">${dessin(theme).replaceAll('.dc.html"', '.html"')}</div>
</body>
</html>
`;

async function main() {
  const args = process.argv.slice(2);
  const motif = args.find((x) => !x.startsWith('--')) ?? '';
  const choisis = ECRANS.filter(({ fichier }) => fichier.includes(motif));
  for (const d of ['ecrans', 'captures']) mkdirSync(join(RACINE, d), { recursive: true });
  for (const e of choisis) writeFileSync(join(RACINE, 'ecrans', `${e.fichier}.html`), page(e));
  writeFileSync(join(RACINE, 'jetons.css'), css());
  writeFileSync(join(RACINE, 'jetons.json'), `${JSON.stringify(JETONS, null, 1)}\n`);
  console.log(`${choisis.length} écrans écrits, et les jetons`);
  if (!args.includes('--captures')) return;

  const { chromium } = await import('playwright');
  const { audit } = await import(pathToFileURL(join(RACINE, '../../../../e2e/ecran.ts')).href);
  const navigateur = await chromium.launch();
  /** Le PNG de Playwright, réécrit en WebP par le navigateur : aucune bibliothèque d'images. */
  const enWebp = async (p, png, fichier) => {
    const url = await p.evaluate(async (b64) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const toile = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      toile.getContext('2d').drawImage(image, 0, 0);
      return toile.toDataURL('image/webp', 0.9);
    }, png.toString('base64'));
    writeFileSync(join(RACINE, fichier), Buffer.from(url.split(',')[1], 'base64'));
  };
  const file = [...choisis];
  await Promise.all(Array.from({ length: 4 }, async () => {
    const p = await navigateur.newPage({ deviceScaleFactor: 2 });
    for (let e = file.shift(); e; e = file.shift()) {
      await p.setViewportSize({ width: e.w, height: e.h });
      await p.goto(pathToFileURL(join(RACINE, 'ecrans', `${e.fichier}.html`)).href, { waitUntil: 'load' });
      await p.evaluate(() => document.fonts.ready);
      const defauts = await p.evaluate(audit);
      if (defauts.length) console.log(`${e.fichier}\n  ${defauts.join('\n  ')}`);
      // La carte graphique refuse parfois une capture quand plusieurs partent ensemble : une seconde fois suffit.
      const png = await p.screenshot().catch(() => p.screenshot());
      await enWebp(p, png, `captures/${e.fichier}.webp`);
    }
  }));
  if (!motif) await planches(navigateur, enWebp);
  await navigateur.close();
}

/** Les écrans rangés par sujet, sur un fond pastel. */
const PLANCHES = [
  ['planche-1-jour', '#EBC9AE', [['Main', 'Accueil-reperes', 'Accueil-journal', 'Journal-soir'], ['Ajouter', 'Ajouter-plat', 'Repas', 'Repas-aliments', 'Tel-quel']]],
  ['planche-2-recettes', '#C9CFA0', [['Recettes', 'Recettes-envies', 'Filtres', 'Recherche'], ['Recette', 'LowFODMAP', 'Recette-adaptee']]],
  ['planche-3-frigo-analyse', '#C3C4E0', [['Frigo', 'Frigo-contenu', 'Frigo-recettes', 'Analyse', 'Analyse-reperes']]],
  ['planche-4-jauge-depassement', '#E5BCBD', [['Jauge-reste', 'Jauge-soir', 'Jauge-trop'], ['Accueil-depasse', 'Journal-depasse']]],
];
async function planches(navigateur, enWebp) {
  const p = await navigateur.newPage();
  for (const [nom, fond, rangs] of PLANCHES) {
    const page = `<style>body{margin:0}main{display:inline-flex;flex-direction:column;gap:44px;padding:70px;background:${fond}}div{display:flex;gap:44px;justify-content:center}img{width:440px;border-radius:46px;box-shadow:0 24px 60px rgba(74,44,24,.38)}</style><main>${rangs.map((r) => `<div>${r.map((k) => `<img src="captures/${k}.webp">`).join('')}</div>`).join('')}</main>`;
    const brouillon = join(RACINE, 'ecrans', '.planche.html');
    writeFileSync(brouillon, page.replaceAll('captures/', '../captures/'));
    await p.goto(pathToFileURL(brouillon).href, { waitUntil: 'load' });
    await enWebp(p, await p.locator('main').screenshot(), `${nom}.webp`);
  }
  rmSync(join(RACINE, 'ecrans', '.planche.html'));
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
