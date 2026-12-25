// Compare l'appli à ses maquettes : node doc/specs/v2/maquettes/source/comparer.mjs <dossier de captures> [motif]
// Une capture porte le nom de sa maquette (Main.png, Recette.webp…), en 390 × 844, à une ou deux fois la taille.
// Pour chacune, <dossier>/ecarts/<nom>.png montre la maquette, l'appli et ce qui diffère. La part d'écart sert à trier, pas à juger : un œil regarde.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MAQUETTES = join(dirname(fileURLToPath(import.meta.url)), '../captures');
const [dossier, motif = ''] = process.argv.slice(2);
if (!dossier) throw new Error('Donne le dossier des captures de l’appli.');
const attendues = new Set(readdirSync(MAQUETTES).map((f) => basename(f, '.webp')));
const captures = readdirSync(dossier).filter((f) => /\.(png|webp)$/.test(f) && f.includes(motif));
const sans = captures.filter((f) => !attendues.has(basename(f, extname(f))));
if (sans.length) console.log(`Sans maquette : ${sans.join(', ')}`);

const { chromium } = await import('playwright');
const navigateur = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await navigateur.newPage();
await page.goto(pathToFileURL(join(MAQUETTES, readdirSync(MAQUETTES)[0])).href);
mkdirSync(join(dossier, 'ecarts'), { recursive: true });
const rang = [];
for (const f of captures) {
  const nom = basename(f, extname(f));
  if (!attendues.has(nom)) continue;
  const { url, part } = await page.evaluate(async ([a, b]) => {
    const charger = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
    const [m, p] = await Promise.all([charger(a), charger(b)]);
    const [L, H] = [390, Math.round((390 * m.naturalHeight) / m.naturalWidth)];
    // Réduites puis floutées de deux points : le lissage du texte et le grain des photos ne comptent pas.
    const lire = (i) => { const c = new OffscreenCanvas(L, H).getContext('2d', { willReadFrequently: true }); c.filter = 'blur(2px)'; c.drawImage(i, 0, 0, L, H); return c.getImageData(0, 0, L, H); };
    const [x, y] = [lire(m), lire(p)];
    const carte = new ImageData(L, H);
    let n = 0;
    for (let k = 0; k < x.data.length; k += 4) {
      const d = Math.max(...[0, 1, 2].map((c) => Math.abs(x.data[k + c] - y.data[k + c])));
      if (d > 24) n++;
      const gris = 235 - 0.25 * (235 - y.data[k + 1]);
      carte.data.set(d > 24 ? [38, 34, 46, 255] : [gris, gris, gris, 255], k);
    }
    const toile = Object.assign(document.createElement('canvas'), { width: 3 * L + 40, height: H });
    const t = toile.getContext('2d');
    t.fillStyle = '#6B6271'; t.fillRect(0, 0, toile.width, H);
    t.drawImage(m, 0, 0, L, H); t.drawImage(p, L + 20, 0, L, H); t.putImageData(carte, 2 * L + 40, 0);
    return { url: toile.toDataURL('image/png'), part: n / (L * H) };
  }, [join(MAQUETTES, `${nom}.webp`), resolve(dossier, f)].map((c) => pathToFileURL(c).href));
  writeFileSync(join(dossier, 'ecarts', `${nom}.png`), Buffer.from(url.split(',')[1], 'base64'));
  rang.push([part, nom]);
}
await navigateur.close();
for (const [part, nom] of rang.sort((a, b) => b[0] - a[0])) console.log(`${(100 * part).toFixed(1).padStart(5)} %  ${nom}`);
console.log(`Pas encore capturées : ${[...attendues].filter((n) => n !== 'Palette' && n.includes(motif) && !rang.some(([, x]) => x === n)).join(', ') || 'aucune'}`);
