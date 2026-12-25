import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayBlocks, scoreBlocks, type Block, type Eaten } from './gauge.ts';

/** « 3 morning 8 noon 9 empty » : les blocs, comptés dans l'ordre. */
function count(blocks: readonly Block[]): string {
  const runs: [Block, number][] = [];
  for (const block of blocks) {
    const last = runs.at(-1);
    if (last?.[0] === block) last[1]++;
    else runs.push([block, 1]);
  }
  return runs.map(([block, n]) => `${n} ${block}`).join(' ');
}
const eaten = (breakfast: number, lunch = 0, dinner = 0): Eaten => ({ breakfast, lunch, dinner });
const day = (parts: Eaten, budget: number | null = 1961) => count(dayBlocks(parts, budget));

test('J32 les exemples du PRD', () => {
  assert.equal(day(eaten(314, 727)), '3 morning 8 noon 9 empty');
  assert.equal(day(eaten(314, 727, 343)), '3 morning 8 noon 3 evening 6 empty');
  assert.equal(day(eaten(314, 727, 1040)), '3 morning 7 noon 9 evening 1 over');
  assert.equal(day(eaten(20)), '1 morning 19 empty');
});

test('J32 sans cible, ou rien de noté : tout est vide', () => {
  assert.equal(day(eaten(633), null), '20 empty');
  assert.equal(day(eaten(0)), '20 empty');
});

test('J32 tant qu’il reste une calorie, un bloc est vide ; pile dans le budget, aucun', () => {
  assert.equal(day(eaten(500, 1460)), '5 morning 14 noon 1 empty');
  assert.equal(day(eaten(500, 1461)), '5 morning 15 noon');
});

test('J32 dès une calorie de trop, un bloc est hachuré', () => {
  assert.equal(day(eaten(500, 1462)), '5 morning 14 noon 1 over');
});

test('J32 une section notée garde un bloc, même serrée entre les autres ou en plein dépassement', () => {
  assert.equal(day(eaten(1900, 5, 5)), '17 morning 1 noon 1 evening 1 empty');
  assert.equal(day(eaten(3, 3, 1950)), '1 morning 1 noon 17 evening 1 empty');
  assert.equal(day(eaten(1900, 300, 5)), '16 morning 1 noon 1 evening 2 over');
  assert.equal(day(eaten(6000, 5000, 5000), 800), '1 morning 1 noon 1 evening 17 over');
});

test('J32 toujours vingt blocs, dans l’ordre du jour, quels que soient les nombres', () => {
  const order: Block[] = ['morning', 'noon', 'evening', 'empty', 'over'];
  for (let i = 0; i < 4000; i++) {
    const parts = eaten((i * 37) % 1500, (i * 101) % 1700, (i * 59) % 2100);
    const budget = 800 + ((i * 13) % 2600);
    const blocks = dayBlocks(parts, budget);
    const total = Math.floor(parts.breakfast + parts.lunch + parts.dinner + 0.5);
    const shown = JSON.stringify([parts, budget, count(blocks)]);
    assert.equal(blocks.length, 20, shown);
    assert.deepEqual([...blocks].sort((a, b) => order.indexOf(a) - order.indexOf(b)), blocks, shown);
    assert.equal(blocks.includes('morning'), parts.breakfast > 0, shown);
    assert.equal(blocks.includes('noon'), parts.lunch > 0, shown);
    assert.equal(blocks.includes('evening'), parts.dinner > 0, shown);
    assert.equal(blocks.includes('empty'), total < budget, shown);
    assert.equal(blocks.includes('over'), total > budget, shown);
  }
});

test('J25 le score remplit la même jauge, en gris', () => {
  assert.equal(count(scoreBlocks(41)), '8 guide 12 empty');
  assert.equal(count(scoreBlocks(1)), '1 guide 19 empty');
  assert.equal(count(scoreBlocks(99)), '19 guide 1 empty');
  assert.equal(count(scoreBlocks(100)), '20 guide');
  assert.equal(count(scoreBlocks(0)), '20 empty');
  assert.equal(count(scoreBlocks(null)), '20 empty');
});
