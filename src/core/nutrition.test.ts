import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import { round } from './numbers.ts';
import { factor, lineAmounts, totals } from './nutrition.ts';
import { type Basis, NUTRIENTS, type Quantity, type Totals, type Values } from './types.ts';

type Line = Values & Quantity & { basis: Basis };

const url = new URL('../../doc/specs/reference/base/corpus_reel_2025.json', import.meta.url);
const corpus: Record<string, string & number>[] = JSON.parse(readFileSync(url, 'utf8')).aliments;

/** Une ligne d'un des 46 aliments réels. Leur sel n'est pas dans le fichier : il est inconnu. */
function real(code: string, quantity: number, unit_amount = 1): Line {
  const food = corpus.find((item) => item.code === code)!;
  const { kcal, proteines, glucides, lipides, fibres, sucres } = food as Record<string, number>;
  const values = { kcal: kcal!, protein: proteines!, carbs: glucides!, fat: lipides!, fiber: fibres!, sugars: sucres! };
  return { ...values, salt: null, basis: 'g', quantity, unit_label: 'x', unit_amount };
}

const near = (actual: number, expected: number, what = 'total') =>
  assert.ok(Math.abs(actual - expected) <= 1e-9, `${what} : ${actual} au lieu de ${expected}`);

const EGGS = real('22000', 2, 50);
const RICE = real('9104', 150);
const TOMATO = real('20385', 1, 120);
const LUNCH = [EGGS, RICE, TOMATO];
/** Un produit scanné sans réseau : que des « ? ». */
const UNKNOWN: Line = {
  ...{ kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null },
  ...{ basis: 'g', quantity: 125, unit_label: 'g', unit_amount: 1 },
};

test('J2 2 œufs, 150 g de riz cuit, 1 tomate : 395,54 kcal, affiché 396 ; P 18, G 54, L 11', () => {
  const total = totals(LUNCH);
  near(total.kcal, 395.54);
  near(total.protein, 18.245);
  near(total.carbs, 54.288);
  near(total.fat, 10.88);
  assert.deepEqual([total.kcal, total.protein, total.carbs, total.fat].map(round), [396, 18, 54, 11]);
});

test('J3 deux portions doublent le total ; les lignes restent pour une portion', () => {
  const total = totals(LUNCH, 2);
  near(total.kcal, 791.08);
  assert.equal(round(total.kcal), 791);
  assert.equal(lineAmounts(RICE).kcal, 232.5);
});

test('J4 une quantité qui absorbe les portions garde le total', () => {
  near(totals([{ ...RICE, quantity: 150 * 1.5 }]).kcal, totals([RICE], 1.5).kcal);
  near(totals([RICE], 1.5).kcal, 348.75);
});

test('J2 valeurs pour 100 g, pour 100 ml ou pour 1 pièce', () => {
  const q = { quantity: 3, unit_label: 'x', unit_amount: 50 };
  assert.equal(factor({ ...q, basis: 'g' }), 1.5);
  assert.equal(factor({ ...q, basis: 'ml' }), 1.5);
  assert.equal(factor({ ...q, basis: 'piece' }), 150);
});

test('J19 une valeur inconnue reste inconnue, un zéro reste zéro', () => {
  assert.equal(lineAmounts(RICE).salt, null);
  assert.equal(lineAmounts(RICE).sugars, 0);
  assert.deepEqual(new Set(Object.values(lineAmounts(UNKNOWN))), new Set([null]));
});

test('J19 chaque nutriment compte ses propres inconnues, sans changer ce qui est connu', () => {
  const total = totals([...LUNCH, UNKNOWN]);
  near(total.kcal, 395.54);
  assert.equal(total.kcal_unknown, 1);
  assert.equal(total.sugars_unknown, 1);
  assert.equal(total.salt_unknown, 4);
  assert.equal(total.salt, 0);
});

test('C6 300 g de lentilles cuites : 375 kcal, contre 331 par les macros', () => {
  const { kcal, protein, carbs, fat } = totals([real('20360', 300)]);
  assert.equal(round(kcal), 375);
  assert.equal(round(4 * protein + 4 * carbs + 9 * fat), 331);
});

test('J2 même résultat que la vue entry_total, valeurs inconnues comprises', async () => {
  // Suite pseudo-aléatoire figée : le même essai à chaque fois.
  let seed = 2025;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = <T>(choices: readonly T[]): T => choices[Math.floor(random() * choices.length)]!;
  const value = () => pick([null, 0, random() * 900, Math.round(random() * 1000) / 10]);
  const amounts: Pick<Line, 'basis' | 'quantity' | 'unit_amount'>[] = [
    { basis: 'g', quantity: 0.01, unit_amount: 1 },
    { basis: 'g', quantity: 129.0323, unit_amount: 1 },
    { basis: 'g', quantity: 5000, unit_amount: 1 },
    { basis: 'g', quantity: 2, unit_amount: 50 },
    { basis: 'ml', quantity: 1 / 3, unit_amount: 343 },
    { basis: 'piece', quantity: 1.5, unit_amount: 1 },
    { basis: 'piece', quantity: 2, unit_amount: 6 },
  ];
  const line = (): Line => ({
    ...{ kcal: value(), protein: value(), carbs: value(), fat: value(), fiber: value(), sugars: value(), salt: value() },
    ...{ ...pick(amounts), unit_label: 'x' },
  });
  const entries = Array.from({ length: 60 }, (_, i) => ({
    portions: pick([1, 2, 0.05, 1.5169]),
    lines: Array.from({ length: i % 8 }, line), // sans ligne : analyse en attente
  }));
  entries.push({ portions: 1, lines: [...LUNCH, UNKNOWN] });

  const db = openNode();
  await openSchema(db);
  const columns = ['quantity', 'unit_label', 'unit_amount', 'basis', ...NUTRIENTS] as const;
  const marks = columns.map(() => '?');
  const addEntry = "INSERT INTO entry (day, time, meal, portions) VALUES ('2026-12-24', '12:00', 'lunch', ?)";
  const addLine = `INSERT INTO entry_line (entry_id, position, name, ${columns}) VALUES (?, ?, 'x', ${marks})`;
  for (const { portions, lines } of entries) {
    const { lastId } = await db.run(addEntry, [portions]);
    await db.batch(addLine, lines.map((l, i) => [lastId, i, ...columns.map((column) => l[column])]));
  }

  const views = await db.all<Totals & { lines: number }>('SELECT * FROM entry_total ORDER BY entry_id');
  assert.equal(views.length, entries.length);
  views.forEach((view, i) => {
    const { lines, portions } = entries[i]!;
    const total = totals(lines, portions);
    assert.equal(view.lines, lines.length);
    for (const n of NUTRIENTS) {
      near(total[n], view[n], `entrée ${i}, ${n}`);
      assert.equal(total[`${n}_unknown`], view[`${n}_unknown`], `entrée ${i}, ${n} inconnus`);
    }
  });
});
