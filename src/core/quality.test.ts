import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, computedEnergy, readValue } from './quality.ts';

// Tous les verdicts attendus ont été rendus par controles.py, l'original.

test('A3 une teneur se lit sans deviner : absente vaut null, « traces » et « < x » valent 0', () => {
  const cases: [string | null | undefined, number | null, string | null][] = [
    [undefined, null, 'absent'],
    [null, null, 'absent'],
    ['', null, 'absent'],
    [' - ', null, 'absent'],
    ['\u00a0-', null, 'absent'],
    ['traces', 0, 'traces'],
    ['Traces ', 0, 'traces'],
    ['< 0,5', 0, 'inferieur_a_0.5'],
    ['<0.01', 0, 'inferieur_a_0.01'],
    ['<\u00a02', 0, 'inferieur_a_2'],
    ['12,5', 12.5, null],
    ['12.5', 12.5, null],
    ['0', 0, null],
    [' 1140 ', 1140, null],
  ];
  for (const [raw, value, flag] of cases) assert.deepEqual(readValue(raw), { value, flag }, JSON.stringify(raw));
});

test('A3 une forme imprévue arrête la lecture et se montre', () => {
  for (const raw of ['12;5', '1 200', '-5', '< -1', '1,2,3', ',5', '5,', '> 3', '0,5 g', '<', 'trace', '1e3', 'NaN'])
    assert.throws(() => readValue(raw), { message: `valeur inattendue : '${raw}'` });
});

test('A6 énergie calculée : 4 P + 4 G + 9 L + 2 fibres + 7 alcool + 2,4 polyols + 3 acides', () => {
  assert.equal(computedEnergy({ protein: 1, carbs: 10, fat: 100 }), 944);
  assert.equal(computedEnergy({ protein: 0, carbs: 0, fat: 0, fiber: 10, alcohol: 100, polyols: 1000, acids: 10_000 }), 33_120);
  assert.equal(computedEnergy({ protein: 1, carbs: 1, fat: 1, fiber: null, alcohol: null }), 17, 'une valeur facultative inconnue ne bloque pas');
  for (const missing of ['protein', 'carbs', 'fat'])
    assert.equal(computedEnergy({ protein: 1, carbs: 1, fat: 1, [missing]: null }), null, missing);
});

const verdicts: [string, Parameters<typeof check>[0], string[]][] = [
  ['étiquette juste', { kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, sugars: 56.3, saturated: 10.6, salt: 0.107 }, []],
  ['kilojoules pris pour des calories', { kcal: 2252, protein: 6.3, carbs: 57.5, fat: 30.9 }, ['kcal hors de 0..902', 'kcal semble être en kJ']],
  ['lipides manquants', { kcal: 539, protein: 6.3, carbs: 57.5, fat: null }, ['lipides absent']],
  ['calories trop basses', { kcal: 100, protein: 6.3, carbs: 57.5, fat: 30.9 }, ['kcal 100 contre 533 calculées']],
  ['rien', {}, ['kcal absent', 'proteines absent', 'glucides absent', 'lipides absent']],
  ['macros sans calories', { kcal: null, protein: 10, carbs: 10, fat: 10 }, ['kcal absent']],
  ['902 passe', { kcal: 902, protein: 0, carbs: 0, fat: 100 }, []],
  ['902,1 ne passe pas', { kcal: 902.1, protein: 0, carbs: 0, fat: 100 }, ['kcal hors de 0..902']],
  ['macro au-dessus de 100', { kcal: 404, protein: 101, carbs: 0, fat: 0 }, ['proteines hors de 0..100']],
  ['valeurs négatives', { kcal: -1, protein: -0.1, carbs: 0, fat: 0 }, ['proteines hors de 0..100', 'kcal hors de 0..902']],
  ['fibres et sel hors bornes', { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 100.5, salt: 100.5 }, ['fibres hors de 0..100', 'sel hors de 0..100', 'somme des macros > 105 g', 'kcal 0 contre 201 calculées']],
  ['somme de 105', { kcal: 420, protein: 50, carbs: 50, fat: 0, fiber: 3, salt: 2 }, []],
  ['somme de 105,1', { kcal: 420, protein: 50, carbs: 50, fat: 0, fiber: 3, salt: 2.1 }, ['somme des macros > 105 g']],
  ['somme avec un macro inconnu', { kcal: 420, protein: 80, carbs: null, fat: 80 }, ['glucides absent']],
  ['sucres à un demi-gramme', { kcal: 40, protein: 0, carbs: 10, fat: 0, sugars: 10.5 }, []],
  ['sucres au-dessus', { kcal: 40, protein: 0, carbs: 10, fat: 0, sugars: 10.6 }, ['sucres > glucides']],
  ['saturés à un demi-gramme', { kcal: 90, protein: 0, carbs: 0, fat: 10, saturated: 10.5 }, []],
  ['saturés au-dessus', { kcal: 90, protein: 0, carbs: 0, fat: 10, saturated: 10.6 }, ['saturés > lipides']],
  ['kJ justes', { kcal: 100, protein: 0, carbs: 25, fat: 0, kj: 418 }, []],
  ['kJ trop bas', { kcal: 100, protein: 0, carbs: 25, fat: 0, kj: 389 }, ['kJ et kcal incompatibles']],
  ['kJ trop hauts', { kcal: 100, protein: 0, carbs: 25, fat: 0, kj: 451 }, ['kJ et kcal incompatibles']],
  ['kJ à zéro', { kcal: 100, protein: 0, carbs: 25, fat: 0, kj: 0 }, []],
  ['kJ sans calories', { kcal: 0, protein: 0, carbs: 0, fat: 0, kj: 50 }, []],
  ['écart de 20 kcal', { kcal: 40, protein: 0, carbs: 5, fat: 0 }, []],
  ['écart de 20,5 kcal', { kcal: 40.5, protein: 0, carbs: 5, fat: 0 }, ['kcal 40 contre 20 calculées']],
  ['écart de 15 %', { kcal: 400, protein: 0, carbs: 85, fat: 0 }, []],
  ['écart de plus de 15 %', { kcal: 400, protein: 0, carbs: 84.9, fat: 0 }, ['kcal 400 contre 340 calculées']],
  ['calculées à zéro', { kcal: 50, protein: 0, carbs: 0, fat: 0 }, ['kcal 50 contre 0 calculées']],
  ['eau', { kcal: 0, protein: 0, carbs: 0, fat: 0 }, []],
  ['alcool compté', { kcal: 234, protein: 0, carbs: 0, fat: 0, alcohol: 33.4 }, []],
  ['alcool oublié', { kcal: 234, protein: 0, carbs: 0, fat: 0 }, ['kcal 234 contre 0 calculées']],
  ['demi arrondi au pair, comme Python', { kcal: 100.5, protein: 0.125, carbs: 0, fat: 0 }, ['kcal 100 contre 0 calculées']],
  ['demi impair', { kcal: 101.5, protein: 0, carbs: 0.375, fat: 0 }, ['kcal 102 contre 2 calculées']],
  ['rapport de 3,8', { kcal: 380, protein: 25, carbs: 0, fat: 0 }, ['kcal semble être en kJ']],
  ['rapport de 4,6', { kcal: 460, protein: 25, carbs: 0, fat: 0 }, ['kcal semble être en kJ']],
  ['rapport de 4,7', { kcal: 470, protein: 25, carbs: 0, fat: 0 }, ['kcal 470 contre 100 calculées']],
  ['tout à la fois', { kcal: 1000, protein: 60, carbs: 60, fat: -1, sugars: 70, saturated: 5, salt: 101, kj: 1000 }, ['lipides hors de 0..100', 'sel hors de 0..100', 'kcal hors de 0..902', 'somme des macros > 105 g', 'sucres > glucides', 'saturés > lipides', 'kJ et kcal incompatibles', 'kcal 1000 contre 471 calculées']],
];
for (const [name, values, expected] of verdicts)
  test(`P5 même verdict que controles.py : ${name}`, () => assert.deepEqual(check(values), expected));
