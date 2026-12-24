import assert from 'node:assert/strict';
import { test } from 'node:test';
import { portionsFor } from './recipe.ts';

test('R3 250 g servis d’un plat de 1 200 g pour 4 font 0,83 portion', () => {
  const portions = portionsFor({ yield_portions: 4, cooked_weight: 1200 }, 250);
  assert.ok(Math.abs(portions - 0.8333) < 1e-4);
  assert.equal(portionsFor({ yield_portions: 4, cooked_weight: 1200 }, 1200), 4);
});
