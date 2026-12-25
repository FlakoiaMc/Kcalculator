// Écrit les mêmes écrans pour le canevas Design de Claude : node canevas.mjs adresses.json dossier
// adresses.json relie chaque image de ../images à son adresse en ligne ; le dossier reçoit project/canvas.json et un fichier par écran.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { adresses, used } from './kit.mjs';
import { ECRANS } from './construire.mjs';

const [, , table, dossier] = process.argv;
Object.assign(adresses, JSON.parse(readFileSync(table, 'utf8')));
const POLICE = 'https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&amp;display=swap';
const planche = ({ titre, dessin, theme, w, h }) => `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>${titre}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="${POLICE}">
<style>
body{margin:0}
a{color:${theme.ink}}a:hover{color:${theme.ink}}
::placeholder{color:${theme.ink2};opacity:1}
</style>
</helmet>
${dessin(theme)}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;

/* Les rangées du canevas : [clé, titre, x, y]. */
const PAS = 470;
const RANGEES = [['jour', 'Le jour', 0, 0], ['jauge', 'La jauge et ses états', 0, 1290], ['depasse', 'Budget dépassé', PAS * 3 + 200, 1290], ['recettes', 'Recettes', 0, 2580], ['frigo', 'Frigo', 0, 3870], ['analyse', 'Analyse', PAS * 3 + 200, 3870], ['palette', 'Palette', 0, 5160]];
const boards = {};
const notes = {};
mkdirSync(join(dossier, 'project'), { recursive: true });
for (const [cle, titre, x0, y] of RANGEES) {
  const file = ECRANS.filter((e) => e.rangee === cle);
  let x = x0;
  for (const e of file) {
    const html = planche(e);
    writeFileSync(join(dossier, 'project', `${e.fichier}.dc.html`), html);
    boards[`${e.fichier}.dc.html`] = { x, y, w: e.w, h: e.h, title: e.titre, ...(e.h === 844 && e.w === 390 ? { radius: 40 } : { radius: 28 }), ...(html.includes('.dc.html"') ? { is_interactive: true } : {}) };
    x += e.w + 80;
  }
  notes[`t-${cle}`] = { x: x0, y: y - 270, text: titre, kind: 'title1', maxW: x - x0 - 80 };
}
const manque = [...used].filter((k) => !adresses[k]);
if (manque.length) throw new Error(`Images sans adresse : ${manque.join(', ')}`);
writeFileSync(join(dossier, 'project', 'canvas.json'), JSON.stringify({ v: 3, createdOnFiles: { v: 1, at: new Date().toISOString() }, title: 'KCalculator V2 : maquettes', launch: { view: 'canvas' }, pages: [], boards, order: Object.keys(boards), notes, designSystems: [] }, null, 1));
console.log(Object.keys(boards).length, 'planches');
