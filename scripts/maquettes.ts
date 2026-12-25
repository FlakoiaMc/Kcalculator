/**
 * Compare l'appli à ses maquettes (partie 6, « Contrôle d'image ») :
 *   npm run maquettes                     les construit et les compare toutes
 *   npm run maquettes -- Accueil          seulement celles dont le nom contient « Accueil »
 *   npm run maquettes -- Accueil 4210     sur ce port, pour deux agents à la fois
 * Les captures sont dans .captures/maquettes/, et dans ecarts/ : maquette, appli et différence côte à côte. Un écran se regarde toujours ; au-delà
 * de 5 %, il se corrige, ou la raison va dans PROGRESS.md. Les maquettes qui montrent des photos de TheMealDB ne sont que sur le PC.
 */
import { spawnSync } from 'node:child_process';
import { globSync, rmSync } from 'node:fs';
import { basename } from 'node:path';
import { build, failures, PLAYWRIGHT, run } from './lancer.ts';

const [pattern = '', port = '4600'] = process.argv.slice(2);
const where = { cwd: process.cwd(), env: { E2E_PORT: port, DIST_DIR: `dist-${port}` } };
const shots = '.captures/maquettes';

// Le motif avec ses majuscules, comme la comparaison : sous Windows, « Journal » prendrait aussi Accueil-journal.
for (const old of globSync([`${shots}/*.png`, `${shots}/ecarts/*.png`]).filter((path) => basename(path).includes(pattern))) rmSync(old);
const built = await build(where);
const taken = built && (await run('captures', [PLAYWRIGHT, 'test', 'e2e/maquettes.*\\.spec\\.ts', '--project=chromium', `--workers=${process.env.E2E_WORKERS ?? 6}`, ...(pattern ? ['-g', pattern] : [])], { ...where, keep: failures }));
if (built) spawnSync(process.execPath, ['doc/specs/v2/maquettes/source/comparer.mjs', shots, pattern], { stdio: 'inherit' });
process.exitCode = built && taken ? 0 : 1;
