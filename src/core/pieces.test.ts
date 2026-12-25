import assert from 'node:assert/strict';
import { test } from 'node:test';
import { brandAs, doseOf, measuredOf, pieceOf, spokenAs } from './pieces.ts';

const weigh = (name: string) => pieceOf(name)?.amount;

test('A16 le nom le plus long l’emporte, sans accents ni pluriel', () => {
  assert.deepEqual(['noix', 'noix de cajou', 'Œufs durs', 'grosse pomme', 'pommes de terre', 'petits-suisses', 'petite tomate cerise'].map(weigh), [
    ...[5, 1.6, 50, 150, 100, 60, 12],
  ]);
});

test('A16 un aliment qui contient un nom ne le porte pas', () => {
  assert.deepEqual(["huile d'olive", 'beurre de cacahuète', 'salade de tomates', 'xyzzy', ''].map(weigh), [
    ...[undefined, undefined, undefined, undefined, undefined],
  ]);
});

test('A16 une mesure et une dose à la taille de l’aliment', () => {
  assert.deepEqual([measuredOf('tranche', 'saucisson'), measuredOf('tranche', 'pain'), measuredOf('bol', 'céréales')], [8, undefined, 40]);
  assert.deepEqual([doseOf('sucre', '07'), doseOf('fromage blanc', '05'), doseOf('riz', '03'), doseOf('saindoux fondu', '09')], [10, 100, undefined, 10]);
});

test('A16 un plat se sert à l’assiette, un condiment non', () => {
  assert.deepEqual([doseOf('carbonara', '01'), doseOf('plat inconnu', '01'), doseOf('nem', '01'), doseOf('lasagnes', null)], [300, 300, undefined, 300]);
});

test('A16 le nom de la table : le nom entier, ou une marque au début', () => {
  assert.deepEqual([spokenAs('nuggets'), spokenAs('nuggets de blé'), spokenAs('Tacos')], ['nuggets panée poulet', undefined, '?']);
  assert.deepEqual([brandAs('fraises tagada'), brandAs("m&m's"), brandAs('fraises')], ['bonbon gélifié', 'confiserie au chocolat dragéifiée', undefined]);
});
