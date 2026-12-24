/**
 * L'essai rapide d'un morceau : types, tests Node et construction ensemble, puis ses essais de navigateur.
 *   npm run essai -- 4210 accueil entree     construit dans dist-4210, puis joue e2e/accueil*.spec.ts et e2e/entree*.spec.ts
 * N'affiche que ce qui échoue. Le nombre est un port : à chacun le sien, plusieurs essais tournent sans se gêner.
 */
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const [port = '', ...starts] = process.argv.slice(2);
if (!/^\d{4}$/.test(port)) throw new Error('Usage : npm run essai -- <port> <motif>…');
const env = { ...process.env, E2E_PORT: port, DIST_DIR: `dist-${port}`, FORCE_COLOR: '0' };
// Trouvées et non écrites en dur : depuis une copie du dépôt dans .cache/, les bibliothèques sont celles du dossier parent.
const MODULES = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), '..');

/** Lance un outil de node_modules. `keep` : ce qui mérite d'être lu quand il échoue. */
async function step(name: string, args: readonly string[], keep: (output: string) => string): Promise<boolean> {
  const start = performance.now();
  const child = spawn(process.execPath, args, { env });
  // Avec ses enfants : sinon les deux serveurs de Playwright gardent leurs ports et bloquent l'essai suivant.
  const stop = () => (process.platform === 'win32' ? spawnSync('taskkill', ['/PID', `${child.pid}`, '/T', '/F']) : child.kill());
  const tooLong = setTimeout(() => ((output += '\nArrêté après quatre minutes.'), stop()), 240_000);
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (part: Buffer) => (output += part.toString()));
  const code = await new Promise((done) => child.on('close', done));
  clearTimeout(tooLong);
  const time = `${((performance.now() - start) / 1000).toFixed(0)} s`;
  const count = output.match(/^. pass \d+|\d+ passed.*$/m)?.[0].replace(/^. /, '') ?? '';
  console.log(`${code === 0 ? 'ok   ' : 'ÉCHEC'} ${name} (${time}) ${count}`);
  if (code !== 0) console.log(keep(output).split('\n').slice(0, 160).join('\n'));
  return code === 0;
}
const after = (mark: RegExp) => (output: string) => output.slice(Math.max(0, output.search(mark)));
const last = (output: string) => output.split('\n').slice(-30).join('\n');

const tsc = [`${MODULES}/typescript/bin/tsc`, '--noEmit'];
const [types, core, node, built] = await Promise.all([
  step('types', tsc, (output) => output),
  step('types de src/core', [...tsc, '-p', 'tsconfig.core.json'], (output) => output),
  step('tests Node', ['--test', '--test-timeout=30000', '--test-concurrency=4', 'src/**/*.test.ts', 'scripts/**/*.test.ts'], after(/^. failing tests:/m)),
  step('construction', [`${MODULES}/vite/bin/vite.js`, 'build', '--logLevel', 'warn'], last),
]);

const specs = readdirSync('e2e').filter((file) => file.endsWith('.spec.ts') && starts.some((start) => file.startsWith(start)));
let shown = true;
if (built && specs.length) {
  const files = specs.map((file) => file.replaceAll('.', '\\.'));
  shown = await step(`navigateur : ${specs.join(', ')}`, [`${MODULES}/@playwright/test/cli.js`, 'test', '--workers=3', ...files], after(/^ {2}1\) /m));
} else if (built) console.log(`Aucun essai de navigateur ne commence par : ${starts.join(', ') || '(aucun motif)'}`);
process.exitCode = types && core && node && built && shown ? 0 : 1;
