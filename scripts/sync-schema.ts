/**
 * Recopie les références dans src : schema.sql dans src/db/schema.ts, la migration 3 de la V2 dans src/db/migration-3.ts, et les contrats
 * de Claude, ceux de la V2 compris, dans src/ai/contract.ts. Des tests comparent les copies à leur source.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const read = (path: string, folder = 'reference') =>
  readFileSync(new URL(`../doc/specs/${folder}/${path}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const literal = (text: string) => `\`${text.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${')}\``;

function write(path: string, from: string, code: string): void {
  const header = `/** Produit par « npm run schema » depuis doc/specs/${from}. Ne pas modifier à la main. */\n`;
  writeFileSync(new URL(`../${path}`, import.meta.url), header + code);
  console.log(`${path} : écrit.`);
}

write('src/db/schema.ts', 'reference/schema.sql', `export const SCHEMA = ${literal(read('schema.sql'))};\n`);
write('src/db/migration-3.ts', 'v2/reference/migration-3.sql', `export const MIGRATION_3 = ${literal(read('migration-3.sql', 'v2/reference'))};\n`);

const contract = (name: string, folder?: string) => ({
  system: read(`ia/consignes-${name}.txt`, folder),
  schema: JSON.parse(read(`ia/schema-${name}.json`, folder)) as object,
});
const parts = ['analyse', 'choix', 'etiquette'].map((name) => contract(name));
const v2 = ['frigo', 'traduction', 'lien'].map((name) => contract(name, 'v2/reference'));
// Tirée du contenu : elle change avec lui, sans qu'il faille y penser. Un entier, comme analysis.contract_version, qui ne garde que les
// réponses des trois premiers : ceux de la V2 n'y entrent pas.
const version = parseInt(createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 8), 16);
const contracts = ['ANALYSIS', 'CHOICE', 'LABEL', 'FRIDGE', 'TRANSLATION', 'LINK'].map((name, i) => {
  const { system, schema } = [...parts, ...v2][i]!;
  return `\nexport const ${name} = {\n  system: ${literal(system)},\n  schema: ${JSON.stringify(schema, null, 2).replaceAll('\n', '\n  ')},\n};\n`;
});
write('src/ai/contract.ts', 'reference/ia et v2/reference/ia', `export const CONTRACT_VERSION = ${version};\n${contracts.join('')}`);
