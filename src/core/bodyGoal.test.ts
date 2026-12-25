import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bmiPlace, kgAtFat, leanMass } from './bodyGoal.ts';

test('S24 180 cm, 85 kg : 26,2 ; de 60 à 81 kg ; 4 kg au-dessus', () => {
  const place = bmiPlace(85, 180);
  assert.deepEqual([place.bmi, place.from, place.to, place.gap], [26.2, 60, 81, 4]);
  assert.ok(Math.abs(place.at - 11.23 / 20) < 0.001, `à ${place.at} de l’échelle, de 15 à 35`);
});

test('S24 dans le repère, bornes comprises ; en dessous, l’écart est négatif', () => {
  assert.equal(bmiPlace(80, 180).gap, 0);
  assert.deepEqual([bmiPlace(100, 200).gap, bmiPlace(74, 200).gap], [0, 0]); // 25 et 18,5 tout juste
  assert.deepEqual([bmiPlace(58, 180).bmi, bmiPlace(58, 180).gap], [17.9, -2]);
});

test('S24 les bornes en kilos s’arrondissent vers l’intérieur du repère', () => {
  const range = (cm: number) => [bmiPlace(70, cm).from, bmiPlace(70, cm).to];
  // 25 × 1,4² fait 49 tout rond, pas 48,99999.
  assert.deepEqual([range(178), range(140), range(200), range(230)], [[59, 79], [37, 49], [74, 100], [98, 132]]);
});

test('S24 l’écart suit l’IMC affiché : « 25 » est dans le repère, « 25,1 » dit toujours un écart', () => {
  assert.deepEqual([bmiPlace(81.1, 180).bmi, bmiPlace(81.1, 180).gap], [25, 0]);
  assert.deepEqual([bmiPlace(81.2, 180).bmi, bmiPlace(81.2, 180).gap], [25.1, 0.2]);
  for (let cm = 120; cm <= 230; cm++)
    for (let kg = 30; kg <= 300; kg += 0.7) {
      const { bmi, gap } = bmiPlace(kg, cm);
      assert.equal(Math.sign(gap), bmi > 25 ? 1 : bmi < 18.5 ? -1 : 0, `${kg} kg, ${cm} cm`);
    }
});

test('S24 hors de l’échelle, le point reste au bord', () => {
  assert.deepEqual([bmiPlace(150, 170).at, bmiPlace(40, 180).at], [1, 0]);
});

test('S25 80 kg à 18,7 % : 65 kg de masse maigre ; 15 % visés, soit 76,5 kg si le muscle ne bouge pas', () => {
  assert.equal(leanMass(80, 18.7), 65);
  assert.equal(kgAtFat(80, 18.7, 15), 76.5);
  assert.equal(kgAtFat(80, 18.7, 18.7), 80);
  assert.equal(kgAtFat(80, 18.7, 25), 86.7); // une prise se dit pareil
});
