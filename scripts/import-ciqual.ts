/** « npm run ciqual » : refait public/ciqual.sqlite et sa version depuis les fichiers de l'Anses (A1 à A6). */
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NUTRIENTS } from '../src/core/types.ts';
import { anomalies, decode, readCiqual } from './ciqual/read.ts';
import { load, SOURCES } from './ciqual/sources.ts';
import { readUnits } from './ciqual/units.ts';
import { writeCiqual } from './ciqual/write.ts';

const root = join(import.meta.dirname, '..');
const read = async (source: keyof typeof SOURCES) => decode(await load(SOURCES[source], join(root, '.cache/ciqual')));

const [foods, groups, constituents, compositions] = await Promise.all([
  read('foods'), read('groups'), read('constituents'), read('compositions'),
]);
const table = readCiqual({ foods, groups, constituents, compositions });
const units = readUnits(
  readFileSync(join(root, 'doc/specs/reference/base/unites.csv'), 'utf8'),
  new Set(table.map((food) => food.code)),
);

const file = join(root, 'public/ciqual.sqlite');
const version = writeCiqual(file, table, units);
writeFileSync(
  join(root, 'src/db/ciqual-version.ts'),
  `/** Écrit par « npm run ciqual » : la version de public/ciqual.sqlite, connue sans télécharger le fichier (A7). */
export const CIQUAL_VERSION = '${version}';
`,
);
console.log(`${table.length} aliments, ${units.length} mesures, ${statSync(file).size / 1024} Ko, version ${version}`);

// A6 : on montre, on ne corrige pas.
for (const nutrient of NUTRIENTS)
  console.log(`${nutrient} : ${table.filter((food) => food.values[nutrient] == null).length} valeurs absentes`);
const odd = table.flatMap(({ code, name, values }) => anomalies(values).map((note) => `${code} ${name} : ${note}`));
console.log([`${odd.length} écarts d'énergie`, ...odd].join('\n'));
