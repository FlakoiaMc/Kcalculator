/** Ce que `essai` et `verif` ont en commun : lancer un outil de node_modules, et n'en montrer que ce qui échoue. */
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/** Trouvées et non écrites en dur : depuis une copie du dépôt dans .cache/, les bibliothèques sont celles du dossier parent. */
const MODULES = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), '..');
const tsc = [`${MODULES}/typescript/bin/tsc`, '--noEmit'];
export const PLAYWRIGHT = `${MODULES}/@playwright/test/cli.js`;
const VITE = `${MODULES}/vite/bin/vite.js`;

interface Step {
  cwd: string;
  env: NodeJS.ProcessEnv;
  /** Ce qui mérite d'être lu quand il échoue. */
  keep?: (output: string) => string;
  /** Au-delà, il est arrêté. */
  minutes?: number;
  /** Un fichier où suivre sa sortie pendant qu'il tourne. */
  log?: string;
}

export async function run(name: string, args: readonly string[], { cwd, env, keep = String, minutes = 4, log }: Step): Promise<boolean> {
  const start = performance.now();
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, FORCE_COLOR: '0', ...env } });
  // Avec ses enfants : sinon les deux serveurs de Playwright gardent leurs ports et bloquent l'essai suivant.
  const stop = () => (process.platform === 'win32' ? spawnSync('taskkill', ['/PID', `${child.pid}`, '/T', '/F']) : child.kill());
  const tooLong = setTimeout(() => ((output += `\nArrêté après ${minutes} minutes.`), stop()), minutes * 60_000);
  let output = '';
  const file = log ? createWriteStream(log) : undefined;
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', (part: Buffer) => {
      output += part.toString();
      file?.write(part);
    });
  const code = await new Promise((done) => child.on('close', done));
  clearTimeout(tooLong);
  file?.end();
  const time = `${((performance.now() - start) / 1000).toFixed(0)} s`;
  const count = output.match(/^. pass \d+|\d+ passed.*$/m)?.[0].replace(/^\D /, '') ?? '';
  console.log(`${code === 0 ? 'ok   ' : 'ÉCHEC'} ${name} (${time}) ${count}`);
  if (code !== 0) console.log(keep(output).split('\n').slice(0, 160).join('\n'));
  return code === 0;
}

const after = (mark: RegExp) => (output: string) => output.slice(Math.max(0, output.search(mark)));
/** Ce que Playwright dit des essais qui ont cassé, sans la liste des autres : d'abord leurs noms, tous, puis leurs détails, s'il a pu finir. */
export function failures(output: string): string {
  const names = output.search(/^ {2}\d+ failed$/m);
  if (names < 0) return [...(output.match(/^ {2}[x✘] .*$/gm) ?? []), after(/^Arrêté | {2}1\) /m)(output)].join('\n');
  return `${output.slice(names)}\n${after(/^ {2}1\) /m)(output.slice(0, names))}`;
}

/** La construction, seule : quatre secondes, et les essais de navigateur peuvent partir. */
export const build = (where: Pick<Step, 'cwd' | 'env'>): Promise<boolean> =>
  run('construction', [VITE, 'build', '--logLevel', 'warn'], { ...where, keep: (output) => output.split('\n').slice(-30).join('\n') });

/** Types et tests Node, ensemble. */
export async function checks(where: Pick<Step, 'cwd' | 'env'>): Promise<boolean> {
  const all = await Promise.all([
    run('types', tsc, where),
    run('types de src/core', [...tsc, '-p', 'tsconfig.core.json'], where),
    run('tests Node', ['--test', '--test-timeout=30000', '--test-concurrency=4', 'src/**/*.test.ts', 'scripts/**/*.test.ts'], {
      ...where,
      keep: after(/^. failing tests:/m),
    }),
  ]);
  return all.every(Boolean);
}
