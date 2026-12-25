import assert from 'node:assert/strict';
import { test } from 'node:test';
import { oldest } from './store.ts';

test('D15 au-delà de la limite, les images les plus anciennes partent, et pas une de plus', () => {
  const kept = [{ address: 'b', size: 20, seen: 2 }, { address: 'a', size: 20, seen: 1 }, { address: 'd', size: 20, seen: 4 }, { address: 'c', size: 20, seen: 3 }];
  assert.deepEqual(oldest(kept, 80), []);
  assert.deepEqual(oldest(kept, 79), ['a']);
  assert.deepEqual(oldest(kept, 45), ['a', 'b']);
  assert.deepEqual(oldest(kept, 0), ['a', 'b', 'c', 'd']);
  assert.deepEqual(oldest([], 0), []);
});
