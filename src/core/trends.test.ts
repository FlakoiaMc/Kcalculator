import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Budget } from './budget.ts';
import type { DayFact } from './progress.ts';
import { change, changes, comparedDays, dayBars, goalShare, meanOf, readings, smoothPath, split, weekBars } from './trends.ts';

const TODAY = '2026-12-24';
const fact = (day: string, part: Partial<DayFact> = {}) =>
  ({
    ...{ day, entries: 1, pending: 0, net_kcal: 0, kcal: 1000, protein: 50, carbs: 110, fat: 40 },
    ...{ kcal_unknown: 0, protein_unknown: 0, carbs_unknown: 0, fat_unknown: 0, ...part },
  }) as DayFact;
const budget = (kcal: number) => ({ kcal, protein: 100, carbs: 200, fat: 50 }) as Budget;

test('S14 S2 le chemin vers le poids visé, de la première pesée à la dernière, à la perte comme à la prise', () => {
  assert.equal(goalShare(84, 80, 76), 0.5);
  assert.equal(goalShare(60, 63, 66), 0.5);
  assert.equal(goalShare(84, 85, 76), 0);
  assert.equal(goalShare(84, 75, 76), 1);
  assert.equal(goalShare(76, 77, 76), null);
});

test('S14 S2 variations : face à la dernière pesée d’avant la période, null si elle manque ou date trop', () => {
  const list = [
    { day: '2026-07-01', value: 87 },
    { day: '2026-09-12', value: 86 },
    { day: '2026-12-10', value: 81.2 },
    { day: '2026-12-16', value: 80.7 },
    { day: '2026-12-24', value: 80.4 },
  ];
  assert.equal(change(list, 7, TODAY), -0.3);
  assert.equal(change(list, 30, TODAY), null);
  assert.equal(change(list, 90, TODAY), -5.6);
  assert.deepEqual(changes(list, TODAY).map(({ by }) => by), [-0.3, null, -5.6, -6.6]);
  assert.equal(change(list.slice(0, 1), 90, TODAY), null);
  assert.deepEqual(changes(list.slice(4), TODAY).map(({ by }) => by), [null, null, null, null]);
});

test('S25 la masse grasse suit les mêmes règles, sur les seules pesées qui la portent', () => {
  const list = [
    { day: '2026-11-24', kg: 82, body_fat: 20.1 },
    { day: '2026-12-16', kg: 80.7 },
    { day: '2026-12-17', kg: 80.6, body_fat: 19.4 },
    { day: '2026-12-23', kg: 80.5, body_fat: null },
    { day: '2026-12-24', kg: 80.4, body_fat: 18.7 },
  ];
  const fats = readings(list, 'body_fat');
  assert.deepEqual(fats, [{ day: '2026-11-24', value: 20.1 }, { day: '2026-12-17', value: 19.4 }, { day: '2026-12-24', value: 18.7 }]);
  assert.deepEqual(readings(list, 'kg').map(({ value }) => value), [82, 80.7, 80.6, 80.5, 80.4]);
  assert.deepEqual(changes(fats, TODAY).map(({ by }) => by), [-0.7, -1.4, null, -1.4]);
  assert.deepEqual(changes([], TODAY).map(({ by }) => by), [null, null, null, null]);
});

test('S14 S2 variations : 3 jours de tolérance pour 7, 7 pour 30, 15 pour 90 ; un de plus, « ? »', () => {
  const from = (day: string) => [{ day, value: 82 }, { day: TODAY, value: 80 }];
  for (const [days, near, far] of [[7, '2026-12-14', '2026-12-13'], [30, '2026-11-17', '2026-11-16'], [90, '2026-09-10', '2026-09-09']] as const) {
    assert.equal(change(from(near), days, TODAY), -2);
    assert.equal(change(from(far), days, TODAY), null);
  }
});

/** Les points d'un tracé : le départ, puis deux poignées et une arrivée par tronçon. */
const drawn = (path: string) => path.match(/-?[\d.e-]+,-?[\d.e-]+/g)!.map((pair) => pair.split(',').map(Number) as [number, number]);

test('S14 S2 la courbe passe par chaque pesée, sans creux ni bosse entre deux', () => {
  const list = [80, 80, 82, 81.9, 79, 79.1, 79.1, 84].map((y, i) => ({ x: i * i, y }));
  const all = drawn(smoothPath(list));
  assert.deepEqual(all.filter((_, i) => i % 3 === 0), list.map(({ x, y }) => [x, y]));
  for (let i = 1; i < list.length; i++) {
    const [low, high] = [list[i - 1]!.y, list[i]!.y].sort((a, b) => a - b) as [number, number];
    // Une courbe de Bézier reste entre ses quatre points ; monotones, elle l'est aussi.
    const ys = all.slice(3 * i - 3, 3 * i + 1).map(([, y]) => y);
    assert.ok(ys.every((y) => y >= low - 1e-9 && y <= high + 1e-9), `tronçon ${i} : ${ys}`);
  }
});

test('S2 deux pesées font un trait droit ; une seule, un point', () => {
  assert.deepEqual(drawn(smoothPath([{ x: 0, y: 6 }, { x: 3, y: 0 }])), [[0, 6], [1, 4], [2, 2], [3, 0]]);
  assert.equal(smoothPath([{ x: 0, y: 6 }]), 'M0,6');
  assert.equal(smoothPath([]), '');
});

test('S15 S4 la barre garde ses kcal mesurées ; les macros s’en partagent la hauteur', () => {
  // 4 × 50 + 4 × 100 + 9 × 40 = 960 pour 1 000 mesurées.
  assert.deepEqual(split(fact(TODAY, { carbs: 100 })), { fat: 0.375, carbs: 400 / 960, protein: 200 / 960, rest: 0 });
});

test('S15 S4 une macro inconnue laisse sa part non répartie, jamais aux autres (règle 3)', () => {
  assert.deepEqual(split(fact(TODAY, { fat: 0, fat_unknown: 1 })), { fat: 0, carbs: 0.44, protein: 0.2, rest: 0.36 });
  assert.deepEqual(split(fact(TODAY, { protein: 0, carbs: 0, fat: 0 })), { fat: 0, carbs: 0, protein: 0, rest: 1 });
});

test('S4 un jour incomplet a sa barre, un jour vide ou inconnu n’en a pas', () => {
  const facts = new Map([fact('2026-12-21', { kcal_unknown: 1 }), fact('2026-12-22', { kcal: 0, pending: 1 })].map((f) => [f.day, f]));
  const bars = dayBars(['2026-12-21', '2026-12-22', '2026-12-23'], facts, new Map([['2026-12-21', budget(1961)]]));
  assert.deepEqual(bars.map(({ kcal, partial, budget }) => [kcal, partial, budget]), [[1000, true, 1961], [null, true, null], [null, false, null]]);
});

test('S15 S4 à 90 jours, une barre par semaine : la moyenne de ses jours complets, dans les 90 seulement', () => {
  const facts = [
    fact('2026-09-24', { kcal: 9000 }), // le 91e jour
    fact('2026-09-25', { kcal: 1500 }),
    fact('2026-12-22', { kcal: 1000 }),
    fact('2026-12-23', { kcal: 2000 }),
    fact('2026-12-21', { kcal: 100, kcal_unknown: 1 }),
  ];
  const bars = weekBars(facts, new Map([['2026-12-22', budget(1900)], ['2026-12-23', budget(2100)]]), TODAY);
  assert.equal(bars.length, 13);
  assert.deepEqual([bars[0]!.day, bars[0]!.kcal, bars[12]!.day, bars[12]!.kcal, bars[12]!.budget], ['2026-09-25', 1500, '2026-12-17', 1500, 2000]);
  assert.equal(bars[5]!.kcal, null);
});

test('S3 S4 la moyenne mangée et le budget portent sur les mêmes jours ; sans jour complet, sur tous', () => {
  const days = ['2026-12-20', '2026-12-21', '2026-12-22'];
  const facts = [fact('2026-12-20', { kcal: 2000 }), fact('2026-12-21', { kcal: 700, kcal_unknown: 1 })];
  assert.deepEqual(comparedDays(days, facts), ['2026-12-20']);
  assert.deepEqual(comparedDays(days, facts.slice(1)), days);
  const bar = weekBars(facts, new Map([['2026-12-20', budget(1961)], ['2026-12-21', budget(2500)]]), TODAY)[12]!;
  assert.deepEqual([bar.kcal, bar.budget], [2000, 1961]);
});

test('S3 la cible moyenne ignore les jours sans cible', () => {
  assert.equal(meanOf([null, 100, 200, undefined]), 150);
  assert.equal(meanOf([null]), null);
});
