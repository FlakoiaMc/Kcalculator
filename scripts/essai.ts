/**
 * L'essai rapide d'un morceau : types, tests Node et construction ensemble, puis ses essais de navigateur.
 *   npm run essai -- 4210 accueil entree     construit dans dist-4210, puis joue e2e/accueil*.spec.ts et e2e/entree*.spec.ts
 * N'affiche que ce qui échoue. Le nombre est un port : à chacun le sien, plusieurs essais tournent sans se gêner.
 */
import { readdirSync } from 'node:fs';
import { basics, failures, PLAYWRIGHT, run } from './lancer.ts';

const [port = '', ...starts] = process.argv.slice(2);
if (!/^\d{4}$/.test(port)) throw new Error('Usage : npm run essai -- <port> <motif>…');
const where = { cwd: process.cwd(), env: { E2E_PORT: port, DIST_DIR: `dist-${port}` } };

const { ok, built } = await basics(where);
const specs = readdirSync('e2e').filter((file) => file.endsWith('.spec.ts') && starts.some((start) => file.startsWith(start)));
let shown = true;
if (built && specs.length) {
  const files = specs.map((file) => file.replaceAll('.', '\\.'));
  shown = await run(`navigateur : ${specs.join(', ')}`, [PLAYWRIGHT, 'test', '--workers=3', ...files], { ...where, keep: failures });
} else if (built) console.log(`Aucun essai de navigateur ne commence par : ${starts.join(', ') || '(aucun motif)'}`);
process.exitCode = ok && shown ? 0 : 1;
