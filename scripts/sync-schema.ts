/**
 * Recopie doc/specs/reference dans src : schema.sql dans src/db/schema.ts, ia/ dans src/ai/contract.ts.
 * Des tests comparent les copies à leur source.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const read = (path: string) =>
  readFileSync(new URL(`../doc/specs/reference/${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const literal = (text: string) => `\`${text.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${')}\``;

function write(path: string, from: string, code: string): void {
  const header = `/** Produit par « npm run schema » depuis doc/specs/reference/${from}. Ne pas modifier à la main. */\n`;
  writeFileSync(new URL(`../${path}`, import.meta.url), header + code);
  console.log(`${path} : écrit.`);
}

write('src/db/schema.ts', 'schema.sql', `export const SCHEMA = ${literal(read('schema.sql'))};\n`);

const parts = (['analyse', 'choix', 'etiquette'] as const).map((name) => ({
  system: read(`ia/consignes-${name}.txt`),
  schema: JSON.parse(read(`ia/schema-${name}.json`)) as object,
}));
// Tirée du contenu : elle change avec lui, sans qu'il faille y penser. Un entier, comme analysis.contract_version.
const version = parseInt(createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 8), 16);
const contracts = ['ANALYSIS', 'CHOICE', 'LABEL'].map((name, i) => {
  const { system, schema } = parts[i]!;
  return `\nexport const ${name} = {\n  system: ${literal(system)},\n  schema: ${JSON.stringify(schema, null, 2).replaceAll('\n', '\n  ')},\n};\n`;
});
write('src/ai/contract.ts', 'ia', `export const CONTRACT_VERSION = ${version};\n${contracts.join('')}`);
