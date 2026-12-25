/**
 * L'essai rapide d'un morceau : construction, puis, ensemble, types, tests Node et ses essais de navigateur.
 *   npm run essai -- 4210 accueil entree     construit dans dist-4210, puis joue e2e/accueil*.spec.ts et e2e/entree*.spec.ts
 *   npm run essai -- 4210 entree --rejouer   sur la construction déjà faite, sans types ni tests Node : seul un essai a changé
 *   npm run essai -- 4210 entree --webkit    dans le moteur d'iOS
 *   npm run essai -- 4210 entree -g J35      les seuls essais dont le nom dit J35
 *   npm run essai -- 4210 entree --seul src/ui/entry --seul e2e/entree.spec.ts
 *                                            dans une copie du dernier enregistrement, avec ces seuls fichiers du disque : ceux des autres, à moitié
 *                                            écrits, n'y sont pas
 * N'affiche que ce qui échoue. Le nombre est un port : à chacun le sien, plusieurs essais tournent sans se gêner. Seul sur la machine,
 * E2E_WORKERS=6 va deux fois plus vite.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { copyWith } from './copie.ts';
import { build, checks, failures, PLAYWRIGHT, run } from './lancer.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { rejouer: { type: 'boolean' }, webkit: { type: 'boolean' }, grep: { type: 'string', short: 'g' }, seul: { type: 'string', multiple: true } },
});
const [port = '', ...starts] = positionals;
if (!/^\d{4}$/.test(port)) throw new Error('Usage : npm run essai -- <port> <motif>… [--rejouer] [--webkit] [-g <texte>] [--seul <chemin>]…');
const cwd = values.seul ? copyWith(values.seul, `.cache/essai-${port}`, !!values.rejouer) : process.cwd();
const where = { cwd, env: { E2E_PORT: port, DIST_DIR: `dist-${port}`, ...(values.webkit && { E2E_WEBKIT: '1' }) } };
const specs = readdirSync(join(cwd, 'e2e')).filter((file) => file.endsWith('.spec.ts') && starts.some((start) => file.startsWith(start)));

async function browsers(): Promise<boolean> {
  if (!values.rejouer && !(await build(where))) return false;
  if (!specs.length) return console.log(`Aucun essai de navigateur ne commence par : ${starts.join(', ') || '(aucun motif)'}`), true;
  // Depuis le dossier : « kit » jouerait aussi recette-ecrans.webkit, et « pack », recherche-pack.
  const files = specs.map((file) => `[\\\\/]${file.replaceAll('.', '\\.')}`);
  const only = values.grep ? ['-g', values.grep] : [];
  return run(`navigateur : ${specs.join(', ')}`, [PLAYWRIGHT, 'test', `--workers=${process.env.E2E_WORKERS ?? 3}`, ...only, ...files], { ...where, keep: failures });
}

const passed = await Promise.all([values.rejouer || checks(where), browsers()]);
process.exitCode = passed.every(Boolean) ? 0 : 1;
