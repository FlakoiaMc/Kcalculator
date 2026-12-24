import assert from 'node:assert/strict';
import { test } from 'node:test';
import { anomalies, blocks, decode, readCiqual } from './read.ts';

// Trois aliments, écrits comme dans les fichiers de l'Anses : espaces, balises vides, « < » parfois non échappé.
const foods = `<?xml version="1.0" encoding="utf-8" ?>
<TABLE>
   <ALIM>
      <alim_code> 1005 </alim_code>
      <alim_nom_fr> Whisky </alim_nom_fr>
      <alim_nom_sci missing=" " />
      <alim_grp_code> 06 </alim_grp_code>
      <alim_ssgrp_code> 0603 </alim_ssgrp_code>
   </ALIM>
   <ALIM>
      <alim_code> 20360 </alim_code>
      <alim_nom_fr> Lentille, bouillie/cuite à l&apos;eau (aliment moyen) </alim_nom_fr>
      <alim_grp_code> 2 </alim_grp_code>
      <alim_ssgrp_code> 0203 </alim_ssgrp_code>
   </ALIM>
   <ALIM>
      <alim_code> 31054 </alim_code>
      <alim_nom_fr> Chewing-gum, sans sucres </alim_nom_fr>
      <alim_grp_code> 07 </alim_grp_code>
      <alim_ssgrp_code> 0703 </alim_ssgrp_code>
   </ALIM>
</TABLE>`;

const group = (code: string, name: string) =>
  `<ALIM_GRP> <alim_grp_nom_fr> viandes, oeufs, poissons </alim_grp_nom_fr> <alim_ssgrp_code> ${code} </alim_ssgrp_code> <alim_ssgrp_nom_fr> ${name} </alim_ssgrp_nom_fr> </ALIM_GRP>`;
const groups = [
  group('0202', 'pommes de terre et autres tubercules'),
  group('0203', 'légumineuses'),
  group('0410', 'œufs'),
  group('0603', 'boisson alcoolisées'),
  group('0703', 'confiseries non chocolatées'),
].join('\n');

const labels: Record<string, string> = {
  327: 'Energie, Règlement UE N° 1169/2011 (kJ/100 g)',
  328: 'Energie, Règlement UE N° 1169/2011 (kcal/100 g)',
  10004: 'Sel chlorure de sodium (g/100 g)',
  25000: 'Protéines, N x facteur de Jones (g/100 g)',
  31000: 'Glucides (g/100 g)',
  32000: 'Sucres (g/100 g)',
  34000: 'Polyols totaux (g/100 g)',
  34100: 'Fibres alimentaires (g/100 g)',
  40000: 'Lipides (g/100 g)',
  40302: 'AG saturés (g/100 g)',
  52100: 'Vitamine D (µg/100 g)',
  60000: 'Alcool (éthanol) (g/100 g)',
  65000: 'Acides organiques (g/100 g)',
};
const constituents = (names = labels) =>
  Object.entries(names)
    .map(([code, name]) => `<CONST> <const_code> ${code} </const_code> <const_nom_fr> ${name} </const_nom_fr> </CONST>`)
    .join('\n');

const row = (food: string, code: string, value: string) => `   <COMPO>
      <alim_code> ${food} </alim_code>
      <const_code> ${code} </const_code>
      <teneur> ${value} </teneur>
      <min missing=" " />
      <max> 9 </max>
   </COMPO>`;
const values: Record<string, Record<string, string>> = {
  1005: { 327: '1050', 328: '252', 10004: '-', 25000: 'traces', 31000: '0', 32000: '0', 34000: '0', 34100: '< 0,5', 40000: '&lt; 0,5', 40302: '-', 52100: '???', 60000: '36', 65000: '0' },
  20360: { 327: '527', 328: '125', 10004: '0,0075', 25000: '10,1', 31000: '16,2', 32000: '0,2', 34000: '-', 34100: '8,45', 40000: '0,57', 40302: '0,09', 52100: '0', 60000: '0', 65000: '0' },
  31054: { 327: '861', 328: '206', 10004: '0,031', 25000: '0,22', 31000: '76', 32000: '0,088', 34000: '65,7', 34100: '1,95', 40000: '0,25', 40302: '0,17', 52100: '-', 60000: '0', 65000: '-' },
};
const compositions = (changes: Record<string, string> = {}) =>
  Object.entries(values)
    .flatMap(([food, contents]) => Object.entries(contents).map(([code, value]) => row(food, code, changes[`${food}/${code}`] ?? value)))
    .join('\n');

const xml = { foods, groups, constituents: constituents(), compositions: compositions() };
const counts = { foods: 3, constituents: 13 };

test('A1 un bloc se lit malgré un « < » non échappé, une balise vide ou une entité', () => {
  const text = `<T><ROW> <a> < 0,5 </a> <b missing=" " /> <c> Jus d&apos;orange (&lt; 5 &#233;/&#xE9;) </c> </ROW><ROW><a>2</a></ROW></T>`;
  assert.deepEqual([...blocks(text, 'ROW')], [{ a: '< 0,5', c: "Jus d'orange (< 5 é/é)" }, { a: '2' }]);
  assert.throws(() => [...blocks('<ROW><a> caf&eacute; </a></ROW>', 'ROW')], /&eacute;/);
});

test('A1 l’encodage se devine : UTF-8 sans sa marque de début, sinon windows-1252', () => {
  assert.equal(decode(new Uint8Array([0xef, 0xbb, 0xbf, 0x50, 0xc3, 0xa2, 0x74, 0xc3, 0xa9])), 'Pâté');
  assert.equal(decode(new Uint8Array([0x50, 0xe2, 0x74, 0xe9, 0x85])), 'Pâté…');
});

test('A1 la lecture s’arrête si le compte d’aliments ou de constituants change', () => {
  assert.throws(() => readCiqual(xml, { ...counts, foods: 4 }), /3 aliments lus au lieu de 4/);
  assert.throws(() => readCiqual(xml, { ...counts, constituents: 74 }), /13 constituants lus au lieu de 74/);
});

test('A1 un aliment en double ou sans nom arrête la lecture', () => {
  assert.throws(() => readCiqual({ ...xml, foods: foods.replace('31054', '1005') }, counts), /1005/);
  assert.throws(() => readCiqual({ ...xml, foods: foods.replace('<alim_nom_fr> Whisky </alim_nom_fr>', '') }, counts), /1005/);
});

test('A2 un libellé de constituant imprévu arrête la lecture et se montre', () => {
  const wrong: [string, string][] = [
    ['10004', 'Sodium (mg/100 g)'],
    ['10004', 'Sel chlorure de sodium (mg/100 g)'],
    ['328', 'Energie, N x facteur Jones, avec fibres (kcal/100 g)'],
    ['25000', 'Protéines, N x 6.25 (g/100 g)'],
  ];
  for (const [code, label] of wrong)
    assert.throws(
      () => readCiqual({ ...xml, constituents: constituents({ ...labels, [code]: label }) }, counts),
      (error: Error) => error.message.includes(code) && error.message.includes(label),
    );
  const { 40000: _, ...without } = labels;
  assert.throws(() => readCiqual({ ...xml, constituents: constituents(without) }, { ...counts, constituents: 12 }), /40000/);
});

test('A3 chaque valeur vient de son code : absente vaut null, « traces » et « < x » valent 0', () => {
  const [whisky, lentil] = readCiqual(xml, counts);
  assert.deepEqual(whisky?.values, {
    kj: 1050, kcal: 252, salt: null, protein: 0, carbs: 0, sugars: 0, polyols: 0, fiber: 0, fat: 0, saturated: null, alcohol: 36, acids: 0,
  });
  assert.deepEqual(lentil?.values, {
    kj: 527, kcal: 125, salt: 0.0075, protein: 10.1, carbs: 16.2, sugars: 0.2, polyols: null, fiber: 8.45, fat: 0.57, saturated: 0.09, alcohol: 0, acids: 0,
  });
});

test('A3 une teneur imprévue arrête la lecture ; le message montre l’aliment, le constituant et ce qui a été lu', () => {
  assert.throws(() => readCiqual({ ...xml, compositions: compositions({ '20360/31000': '16;2' }) }, counts), /Lentille.*31000.*'16;2'/);
});

test('A3 une teneur manquante, en double ou d’un aliment inconnu arrête la lecture', () => {
  const all = compositions();
  assert.throws(() => readCiqual({ ...xml, compositions: all.replace(row('1005', '40000', '&lt; 0,5'), '') }, counts), /Whisky.*40000/);
  assert.throws(() => readCiqual({ ...xml, compositions: all + row('1005', '40000', '3') }, counts), /Whisky.*40000/);
  assert.throws(() => readCiqual({ ...xml, compositions: all + row('7', '40000', '3') }, counts), /7/);
});

test('A4 le groupe a deux chiffres ; le sous-groupe vient de son nom, pas de celui du groupe', () => {
  assert.deepEqual(
    readCiqual(xml, counts).map(({ code, name, group, subgroup }) => [code, name, group, subgroup]),
    [
      ['1005', 'Whisky', '06', null],
      ['20360', "Lentille, bouillie/cuite à l'eau (aliment moyen)", '02', 'legumineuses'],
      ['31054', 'Chewing-gum, sans sucres', '07', null],
    ],
  );
});

test('A4 un sous-groupe disparu ou inconnu arrête la lecture', () => {
  assert.throws(() => readCiqual({ ...xml, groups: groups.replace('légumineuses', 'légumes secs') }, counts), /legumineuses/);
  assert.throws(() => readCiqual({ ...xml, groups: groups.replace('0703', '0799') }, counts), /0703/);
});

test('A6 le contrôle compte l’alcool, et les polyols une seule fois', () => {
  const [whisky, lentil, gum] = readCiqual(xml, counts);
  assert.deepEqual([whisky, lentil, gum].map((food) => anomalies(food!.values)), [[], [], []]);
  assert.deepEqual(anomalies({ ...whisky!.values, alcohol: 0 }), ['kcal 252 contre 0 calculées']);
  assert.deepEqual(anomalies({ ...lentil!.values, kcal: null, fat: null }), [], 'une valeur absente est listée à part');
});
