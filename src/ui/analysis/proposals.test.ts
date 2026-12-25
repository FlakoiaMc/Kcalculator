import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DishLine } from '../../core/dish.ts';
import type { Family } from '../../core/family.ts';
import type { Hint } from '../../core/hints.ts';
import type { ShelfDish } from '../library.ts';
import { hintCard, proposals } from './proposals.ts';

const line = (family: Family | null, grams: number | null, base?: string) => ({ family, grams, ingredient: base ? { base } : null }) as DishLine;
const DAY = '2026-12-25';
const dish = (title: string, lines: DishLine[], change: Partial<ShelfDish> = {}) =>
  ({ ref: `mealdb:${title}`, title, lines, kind: 'plat', categories: [], card: { kcal: 400 }, ...change }) as unknown as ShelfDish;
const hint = (change: Partial<Hint> = {}): Hint => ({
  ...{ key: 'legume', text: '', brings: { legume: 75 }, without: [], kcal: 650, strict: false, food: { name: 'Lentilles', code: '20360', grams: 75 } },
  ...change,
});

test('S23 une recette se lit par famille, pour une part, au poids servi', () => {
  const { grams, kcal, kind } = hintCard(dish('Curry', [line('legume', 60), line('legume', 20), line('vegetable', 90), line(null, 30)]));
  assert.deepEqual([grams, kcal, kind], [{ legume: 80, vegetable: 90 }, 400, 'plat']);
});

test('S23 un aliment sans poids connu n’apporte pas sa portion, mais il est là : un repère dépassé écarte la recette', () => {
  const chili = dish('Chili', [line('legume', 100), line('red_meat', null)]);
  assert.deepEqual(proposals([hint()], [chili], DAY), [chili]);
  assert.deepEqual(proposals([hint({ without: ['red_meat'] })], [chili], DAY), [null]);
  assert.deepEqual(proposals([hint()], [dish('Houmous', [line('legume', null)])], DAY), [null]);
});

test('S23 deux pistes ne proposent pas deux fois la même recette ; sans recette qui convient, rien', () => {
  const [both, fruit] = [dish('Salade de lentilles aux pommes', [line('legume', 90), line('fruit', 90)]), dish('Compote', [line('fruit', 200)])];
  const fruits = hint({ key: 'fruit', brings: { fruit: 80 } });
  assert.deepEqual(proposals([hint(), fruits], [both, fruit], DAY), [both, fruit]);
  assert.deepEqual(proposals([hint(), fruits], [both], DAY), [both, null]);
  assert.deepEqual(proposals([hint(), fruits], [fruit], DAY), [null, fruit]);
  assert.deepEqual(proposals([hint()], [], DAY), [null]);
});

test('S23 une pâte de tamarin assaisonne : elle ne fait pas une portion de fruit', () => {
  const fruits = hint({ key: 'fruit', brings: { fruit: 80 } });
  const rendang = dish('Rendang', [line('fruit', 90, 'tamarin'), line('red_meat', 120)]);
  const crumble = dish('Crumble', [line('fruit', 70, 'pomme'), line('fruit', 30, 'mûre')]);
  assert.deepEqual(proposals([fruits], [rendang], DAY), [null]);
  assert.deepEqual(proposals([fruits], [rendang, crumble], DAY), [crumble]);
});

test('S23 la recette d’une piste reste la même toute la journée, et change d’un jour à l’autre', () => {
  const dishes = Array.from({ length: 30 }, (_, i) => dish(`Curry ${i}`, [line('legume', 100)]));
  const on = (day: string, all = dishes) => proposals([hint()], all, day)[0]!.title;
  assert.equal(on(DAY), on(DAY, dishes.toReversed()));
  assert.ok(new Set(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'].map((day) => on(day))).size >= 3);
});
