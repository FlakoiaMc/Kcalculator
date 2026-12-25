import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ANALYSIS, CHOICE, CONTRACT_VERSION, FRIDGE, LABEL, LINK, TRANSLATION } from './contract.ts';

const V2 = 'v2/reference';
for (const [name, part, folder = 'reference'] of [
  ['analyse', ANALYSIS],
  ['choix', CHOICE],
  ['etiquette', LABEL],
  ['frigo', FRIDGE, V2],
  ['traduction', TRANSLATION, V2],
  ['lien', LINK, V2],
] as const)
  test(`I3 contract.ts recopie les consignes et le schéma « ${name} » tels quels`, () => {
    const read = (file: string) => readFileSync(new URL(`../../doc/specs/${folder}/ia/${file}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
    assert.equal(part.system, read(`consignes-${name}.txt`), 'relance « npm run schema »');
    assert.deepEqual(part.schema, JSON.parse(read(`schema-${name}.json`)), 'relance « npm run schema »');
  });

test('I13 la version du contrat est un entier, comme sa colonne', () => assert.ok(Number.isSafeInteger(CONTRACT_VERSION)));
