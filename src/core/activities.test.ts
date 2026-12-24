import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ACTIVITIES, DAY_LINES, GOALS, LEISURE_MET, metOf, PACE } from './activities.ts';

const { tables } = JSON.parse(
  readFileSync(new URL('../../doc/specs/reference/moteur/golden.json', import.meta.url), 'utf8'),
);

test('C9 les six objectifs sont ceux de golden.json, ligne à ligne', () => {
  const lines = GOALS.map((g) => ({
    ...{ id: g.id, label: g.label, delta: g.delta },
    ...{ proteinesParKg: g.proteinPerKg, lipidesParKg: g.fatPerKg },
  }));
  assert.deepEqual(lines, tables.objectifs);
});

test('C11 la journée type est celle de golden.json ; les loisirs, à part, sont le reste', () => {
  const lines = DAY_LINES.map((l) => ({ id: l.id, nom: l.label, heures: l.hours, met: l.met }));
  const leisure = tables.journeeParDefaut.at(-1);
  assert.deepEqual(lines, tables.journeeParDefaut.slice(0, -1));
  assert.deepEqual([leisure.id, leisure.met], ['leisure', LEISURE_MET]);
});

test('C12 les 61 activités sont celles de golden.json, ligne à ligne', () => {
  const lines = ACTIVITIES.map((a) => ({ id: a.id, nom: a.label, categorie: a.category, met: a.met }));
  assert.equal(lines.length, 61);
  assert.deepEqual(
    lines,
    tables.activites.map(({ id, nom, categorie, met }: Record<string, unknown>) => ({ id, nom, categorie, met })),
  );
  assert.equal(PACE.usual, tables.activites[0].allureParDefaut);
});

test('C12 course : le MET suit l’allure, jamais sous 3 ; ailleurs, celui de la table', () => {
  assert.deepEqual([metOf('run', 6), metOf('run')], [10, 10]);
  assert.ok(Math.abs(metOf('run', PACE.min) - 21.9) < 1e-9);
  assert.ok(Math.abs(metOf('run', PACE.max) - 4.9) < 1e-9);
  assert.equal(metOf('run', 60), 3);
  assert.equal(metOf('tennis', 6), 7.3);
  assert.throws(() => metOf('inconnu'));
});
