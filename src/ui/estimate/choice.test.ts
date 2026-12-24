import assert from 'node:assert/strict';
import test from 'node:test';
import type { Setup } from '../../db/setups.ts';
import { PER_KG, snap, startChoice, stepBy } from './choice.ts';

const TODAY = '2026-12-24';
const active = {
  goal: 'cut',
  estimate: { protein_per_kg: 2.6, fat_per_kg: 0.9 },
} as Setup;

test('C9 l’objectif choisi dans Setups est réglé ; sinon celui du setup actif, sinon Maintien', () => {
  assert.deepEqual(startChoice('lean-bulk', undefined, active, TODAY), { goal: 'lean-bulk', protein: null, fat: null });
  assert.deepEqual(startChoice(undefined, undefined, active, TODAY), { goal: 'cut', protein: 2.6, fat: null });
  assert.deepEqual(startChoice(undefined, undefined, null, TODAY), { goal: 'maintenance', protein: null, fat: null });
});

test('C18 la saisie laissée revient ; un poids tapé la veille, non', () => {
  const kept = { goal: 'recomp', protein: 2.2, fat: null, kg: 81, day: TODAY } as const;
  assert.deepEqual(startChoice(undefined, kept, active, TODAY), { goal: 'recomp', protein: 2.2, fat: null, kg: 81 });
  assert.deepEqual(startChoice('cut', kept, null, '2026-12-25'), { goal: 'cut', protein: 2.2, fat: null });
});

test('C14 protéines par 0,1 et lipides par 0,05, entre leurs bornes', () => {
  const protein = stepBy(PER_KG.protein.step, PER_KG.protein);
  const fat = stepBy(PER_KG.fat.step, PER_KG.fat);
  assert.deepEqual([protein(2.4, 1), protein(3.2, 1), protein(1.4, -1)], [2.5, null, null]);
  assert.deepEqual([fat(0.9, 1), fat(1.8, 1), fat(0.8, -1)], [0.95, null, null]);
  assert.deepEqual([snap(2.37, 0.1), snap(0.92, 0.05), snap(8.1, 0.25)], [2.4, 0.9, 8]);
});
