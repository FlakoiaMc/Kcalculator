import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { toast, undoToast, useToast } from './toast.ts';

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }));
afterEach(() => mock.timers.reset());

const text = () => useToast.getState().current?.text;

test('J15 l’annonce reste cinq secondes', () => {
  toast('Tomate supprimée');
  mock.timers.tick(4999);
  assert.equal(text(), 'Tomate supprimée');
  mock.timers.tick(1);
  assert.equal(text(), undefined);
});

test('J15 une nouvelle annonce remplace l’ancienne et repart pour cinq secondes', () => {
  toast('un');
  mock.timers.tick(4000);
  toast('deux');
  mock.timers.tick(4000);
  assert.equal(text(), 'deux');
  mock.timers.tick(1000);
  assert.equal(text(), undefined);
});

test('J15 « Annuler » touché deux fois n’agit qu’une fois, et l’annonce disparaît', () => {
  let undone = 0;
  toast('Tomate supprimée', async () => void undone++);
  undoToast();
  undoToast();
  assert.equal(undone, 1);
  assert.equal(text(), undefined);
});
