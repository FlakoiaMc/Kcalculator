import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ANALYSIS, CHOICE, CONTRACT_VERSION, LABEL } from './contract.ts';

const read = (name: string) =>
  readFileSync(new URL(`../../doc/specs/reference/ia/${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

for (const [name, part] of [['analyse', ANALYSIS], ['choix', CHOICE], ['etiquette', LABEL]] as const)
  test(`I3 contract.ts recopie les consignes et le schéma « ${name} » tels quels`, () => {
    assert.equal(part.system, read(`consignes-${name}.txt`), 'relance « npm run schema »');
    assert.deepEqual(part.schema, JSON.parse(read(`schema-${name}.json`)), 'relance « npm run schema »');
  });

test('I13 la version du contrat est un entier, comme sa colonne', () => assert.ok(Number.isSafeInteger(CONTRACT_VERSION)));
