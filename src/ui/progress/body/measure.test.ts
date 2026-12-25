import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aimText, gapText, MEASURES, opensOn, worthText } from './measure.ts';

const plain = (text: string | null) => text && text.replace(/[\u202f\u00a0]/g, ' ');
const goal = { measure: 'body_fat', kg: 76, body_fat: 15 } as const;

test('S25 le poids se dit en kilos, la masse grasse en pour cent ; ses variations, en points', () => {
  const { kg, body_fat } = MEASURES;
  assert.deepEqual([kg.text(80.4), body_fat.text(18.7)].map(plain), ['80,4 kg', '18,7 %']);
  assert.deepEqual([-1.2, 3, null].map(kg.change).map(plain), ['−1,2 kg', '+3 kg', '? kg']);
  assert.deepEqual([-1.2, 3, 0, -2, null].map(body_fat.change).map(plain), ['−1,2 point', '+3 points', '0 point', '−2 points', '? points']);
});

test('S25 l’objectif : celui qui est choisi, dans les deux vues', () => {
  assert.equal(plain(aimText({ ...goal, measure: 'kg' }, 'kg')), 'Visé : 76 kg');
  assert.equal(plain(aimText({ ...goal, measure: 'kg' }, 'body_fat')), 'Visé : 76 kg');
  assert.equal(plain(aimText(goal, 'body_fat')), 'Visé : 15 %');
  assert.equal(plain(aimText(goal, 'kg')), 'Visé : 15 % de masse grasse');
  assert.equal(aimText({ ...goal, body_fat: null }, 'body_fat'), null, 'le poids visé, gardé, ne se montre plus');
});

test('S25 « Corps » s’ouvre sur ce qui est visé ; rien de visé, sur le poids', () => {
  assert.equal(opensOn(goal), 'body_fat');
  assert.equal(opensOn({ ...goal, measure: 'kg' }), 'kg');
  assert.equal(opensOn({ ...goal, body_fat: null }), 'kg');
});

test('S25 15 % visés, à 80 kg et 18,7 % : soit 76,5 kg ; d’après la dernière pesée qui la porte', () => {
  const list = [{ day: '2026-12-01', kg: 80, body_fat: 18.7 }, { day: '2026-12-20', kg: 78, body_fat: null }];
  assert.equal(plain(worthText(list, 15)), 'soit 76,5 kg si ton muscle ne bouge pas');
  assert.equal(worthText(list.slice(1), 15), null, 'jamais mesurée');
  assert.equal(worthText(list, null), null);
});

test('S24 dehors, l’écart se dit en kilos, sans adjectif', () => {
  assert.deepEqual([4, -2, 0.3, 0].map(gapText).map(plain), ['4 kg au-dessus', '2 kg en dessous', '0,3 kg au-dessus', 'Dans le repère']);
});
