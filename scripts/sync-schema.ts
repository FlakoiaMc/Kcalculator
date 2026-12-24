/** Recopie doc/specs/reference/schema.sql dans src/db/schema.ts. Un test compare les deux. */
import { readFileSync, writeFileSync } from 'node:fs';

const source = new URL('../doc/specs/reference/schema.sql', import.meta.url);
const target = new URL('../src/db/schema.ts', import.meta.url);

const sql = readFileSync(source, 'utf8').replaceAll('\r\n', '\n');
const literal = sql.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
writeFileSync(
  target,
  `/** Produit par « npm run schema » depuis doc/specs/reference/schema.sql. Ne pas modifier à la main. */\nexport const SCHEMA = \`${literal}\`;\n`,
);
console.log(`src/db/schema.ts : ${sql.length} caractères recopiés.`);
