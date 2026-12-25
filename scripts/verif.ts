/**
 * La vérification complète, avant `main` : `npm run verif`, une dizaine de minutes, à lancer en arrière-plan.
 * Elle joue une copie de ce qui est sur le disque (.cache/verif) : le projet peut changer pendant ce temps.
 * Ce qui casse se rejoue cinq fois au calme :
 * - jamais vert, il est CASSÉ ;
 * - vert au moins une fois, il est INSTABLE, et .cache/instables.json s'en souvient. Vu deux fois, il bloque : c'est un défaut de
 *   l'appli ou de l'essai, que relancer jusqu'au vert cacherait.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { readReport, remember, sortFailures, type Memory, type Result } from './instables.ts';
import { build, checks, failures, PLAYWRIGHT, run } from './lancer.ts';

const PORT = process.argv[2] ?? '4500';
const REPEAT = 5;
/** Au-delà, ce n'est plus de la malchance : tout rejouer ne dirait rien de plus. */
const TOO_MANY = 25;
const MEMORY = resolve('.cache/instables.json');
const cwd = resolve('.cache/verif');
const start = performance.now();

rmSync(cwd, { recursive: true, force: true, maxRetries: 5 });
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\0');
for (const file of files.filter((file) => file && existsSync(file))) {
  mkdirSync(dirname(join(cwd, file)), { recursive: true });
  copyFileSync(file, join(cwd, file));
}

const env = { E2E_PORT: PORT, DIST_DIR: 'dist' };
const [ok, built, spec] = await Promise.all([checks({ cwd, env }), build({ cwd, env }), run('règles du PRD', ['scripts/regles.ts'], { cwd, env })]);
const { broken, unstable } = built ? await browsers() : { broken: [], unstable: [] };

const memory: Memory = existsSync(MEMORY) ? JSON.parse(readFileSync(MEMORY, 'utf8')) : {};
const seen = (name: string) => memory[name]?.length ?? 0;
for (const { name } of broken) console.log(`CASSÉ    ${name}`);
for (const { name, passed, of } of unstable) {
  const before = seen(name) ? `déjà vu ${seen(name)} fois : trouve la cause avant d'enregistrer` : 'première fois : retiens-le, regarde pourquoi';
  console.log(`INSTABLE ${name}\n         vert ${passed} fois sur ${of} au calme, ${before}`);
}
if (unstable.length) writeFileSync(MEMORY, JSON.stringify(remember(memory, unstable.map(({ name }) => name), today()), null, 2));

const green = ok && spec && built && !broken.length && !unstable.some(({ name }) => seen(name));
console.log(`${green ? 'VERT' : 'ROUGE'} en ${Math.round((performance.now() - start) / 60_000)} min. Sorties et rapports d'échec : .cache/verif`);
process.exitCode = green ? 0 : 1;

async function browsers() {
  const failed = (await play('navigateur, tous les essais', ['--workers=8'], 'essais')).filter(({ ok }) => !ok);
  // Pour les regarder d'ici, avec npm run planche.
  if (existsSync(join(cwd, '.captures'))) cpSync(join(cwd, '.captures'), '.captures', { recursive: true });
  if (!failed.length || failed.length > TOO_MANY) return { broken: failed, unstable: [] };
  const only = [...new Set(failed.map(({ where }) => where.replaceAll('.', '\\.')))];
  const projects = [...new Set(failed.map(({ project }) => `--project=${project}`))];
  return sortFailures(failed, await play(`rejoués ${REPEAT} fois au calme`, [...only, ...projects, `--repeat-each=${REPEAT}`, '--workers=2'], 'rejoues'));
}

async function play(name: string, args: readonly string[], file: string): Promise<Result[]> {
  const report = join(cwd, `${file}.json`);
  const where = { cwd, env: { ...env, PLAYWRIGHT_JSON_OUTPUT_FILE: report }, minutes: 25, log: join(cwd, `${file}.txt`), keep: failures };
  await run(name, [PLAYWRIGHT, 'test', '--reporter=list,json', ...args], where);
  if (!existsSync(report)) throw new Error(`Playwright n'a pas rendu son rapport : lis .cache/verif/${file}.txt`);
  return readReport(JSON.parse(readFileSync(report, 'utf8')));
}

function today(): string {
  return new Date().toLocaleDateString('sv');
}
