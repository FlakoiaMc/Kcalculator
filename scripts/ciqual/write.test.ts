import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { openNode } from '../../src/db/node.ts';
import type { CiqualFood } from './read.ts';
import type { CiqualUnit } from './units.ts';
import { writeCiqual } from './write.ts';

const folder = mkdtempSync(join(tmpdir(), 'ciqual-'));
after(() => rmSync(folder, { recursive: true }));

const egg: CiqualFood = {
  code: '22000', name: 'Oeuf cru', group: '04', subgroup: 'oeufs', family: 'egg',
  values: { kcal: 140, protein: 12.8, carbs: 0.06, fat: 9.83, fiber: 0, sugars: 0.06, salt: 0.31, kj: 582, alcohol: 0 },
};
const leek: CiqualFood = {
  code: '20040', name: 'Poireau, cuit', group: '02', subgroup: null, family: 'vegetable',
  values: { kcal: null, protein: 0.81, carbs: null, fat: 0, fiber: null, sugars: null, salt: 0.0065 },
};
const unit: CiqualUnit = { code: '22000', label: 'œuf sans coquille', kind: 'piece', amount: 50, position: 0 };

test('A1 le fichier rend les aliments, les mesures et la version ; une valeur absente reste NULL', async () => {
  const path = join(folder, 'a.sqlite');
  const version = writeCiqual(path, [egg, leek], [unit]);
  const db = openNode(path);
  assert.deepEqual(await db.all('SELECT * FROM food ORDER BY code DESC'), [
    { code: '22000', name: 'Oeuf cru', food_group: '04', food_subgroup: 'oeufs', family: 'egg', kcal: 140, protein: 12.8, carbs: 0.06, fat: 9.83, fiber: 0, sugars: 0.06, salt: 0.31 },
    { code: '20040', name: 'Poireau, cuit', food_group: '02', food_subgroup: null, family: 'vegetable', kcal: null, protein: 0.81, carbs: null, fat: 0, fiber: null, sugars: null, salt: 0.0065 },
  ]);
  assert.deepEqual(await db.all('SELECT * FROM food_unit'), [unit]);
  assert.deepEqual(await db.all('SELECT * FROM meta'), [{ key: 'version', value: version }]);
  await db.close();
});

test('A1 même source : même version et mêmes octets, en remplaçant le fichier d’avant', () => {
  const [a, b] = [join(folder, 'a.sqlite'), join(folder, 'b.sqlite')];
  writeCiqual(b, [egg], []);
  assert.equal(writeCiqual(a, [egg, leek], [unit]), writeCiqual(b, [egg, leek], [unit]));
  assert.ok(readFileSync(a).equals(readFileSync(b)));
});

test('A7 la version change dès que change un nom, une valeur, un groupe ou une mesure', () => {
  const version = (foods: CiqualFood[], units = [unit]) => writeCiqual(join(folder, 'c.sqlite'), foods, units);
  const versions = [
    version([egg]),
    version([{ ...egg, name: 'Œuf cru' }]),
    version([{ ...egg, subgroup: null }]),
    version([{ ...egg, values: { ...egg.values, salt: null } }]),
    version([{ ...egg, values: { ...egg.values, salt: 0 } }]),
    version([egg], [{ ...unit, amount: 55 }]),
    version([egg], [{ ...unit, position: 1 }]),
  ];
  assert.equal(new Set(versions).size, versions.length);
});
