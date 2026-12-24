import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readUnits } from './units.ts';

const header = 'unite,code_ciqual,grammes,origine\n';
const codes = new Set(['1', '20172']);

test('A5 une mesure se lit sans le « 1 » de son libellé, virgules et demies comprises', () => {
  const csv = `${header}1 œuf sans coquille,1,50,R\r\n"1 verre de lait, 20 cl",1,206,C\n½ avocat,1,75,"R, E"\n`;
  assert.deepEqual(readUnits(csv, codes), [
    { code: '1', label: 'œuf sans coquille', kind: 'piece', amount: 50, position: 0 },
    { code: '1', label: 'verre de lait, 20 cl', kind: 'verre', amount: 206, position: 1 },
    { code: '1', label: '½ avocat', kind: 'autre', amount: 75, position: 2 },
  ]);
});

test('A5 le genre suit les mots de l’analyse (I8) : « un avocat » ne vaut pas une moitié', () => {
  const kinds: [string, string][] = [
    ["1 c. à soupe d'huile", 'cuillere_a_soupe'],
    ['1 c. à café de miel', 'cuillere_a_cafe'],
    ['1 tranche de pain de mie', 'tranche'],
    ['1 bol de riz cuit', 'bol'],
    ["1 poignée d'amandes", 'poignee'],
    ['1 carré de chocolat noir', 'piece'],
    ['⅕ de baguette', 'autre'],
    ['1 assiette de pâtes cuites', 'autre'],
    ['1 portion de lentilles cuites', 'autre'],
  ];
  const csv = header + kinds.map(([unit]) => `${unit},1,10,V`).join('\n');
  assert.deepEqual(readUnits(csv, codes).map((unit) => unit.kind), kinds.map(([, kind]) => kind));
});

test('A5 une mesure sans code prend l’aliment choisi ; sans choix, l’import s’arrête et montre la ligne', () => {
  assert.equal(readUnits(`${header}1 tomate cerise,,15,V`, codes)[0]?.code, '20172');
  assert.throws(() => readUnits(`${header}1 grain de raisin,,5,V`, codes), /1 grain de raisin,,5,V/);
});

test('A5 un code absent de la table, un poids illisible ou un autre en-tête arrête l’import', () => {
  assert.throws(() => readUnits(`${header}1 tomate,99999,120,R`, codes), /99999/);
  assert.throws(() => readUnits(`${header}1 tomate,1,?,R`, codes), /1 tomate,1,\?,R/);
  assert.throws(() => readUnits('unite,grammes\n1 tomate,120', codes), /unite,grammes/);
});

test('A5 les cinquante mesures de unites.csv passent, une seule fois par aliment et libellé', () => {
  const csv = readFileSync(new URL('../../doc/specs/reference/base/unites.csv', import.meta.url), 'utf8');
  const everything = { has: () => true } as unknown as ReadonlySet<string>;
  const units = readUnits(csv, everything);
  assert.equal(units.length, 50);
  assert.equal(new Set(units.map(({ code, label }) => `${code} ${label}`)).size, 50);
  assert.ok(units.every(({ code }) => /^\d+$/.test(code)));
});
