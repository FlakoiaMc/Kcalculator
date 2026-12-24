import assert from 'node:assert/strict';
import test from 'node:test';
import type { Week } from '../../core/estimate.ts';
import { napOf, outdated } from './sport.ts';

const WEEK: Week = { hours: {}, mets: {}, sports: [{ id: 'run', hours: 3.5, pace: 6 }] };

test('C20 un setup estimé avec l’autre réglage du sport demande une nouvelle estimation', () => {
  const withSport = napOf(WEEK, 'included');
  const without = napOf(WEEK, 'daily');
  assert.ok(withSport > without);
  assert.equal(outdated({ nap: withSport }, 'daily', WEEK), true);
  assert.equal(outdated({ nap: without }, 'included', WEEK), true);
  assert.equal(outdated({ nap: without }, 'daily', WEEK), false);
  assert.equal(outdated({ nap: withSport }, 'included', WEEK), false);
});

test('C20 à la main, ou sans sport dans la semaine type, il n’y a rien à refaire', () => {
  assert.equal(outdated(null, 'daily', WEEK), false);
  const quiet = { ...WEEK, sports: [] };
  assert.equal(outdated({ nap: napOf(quiet, 'included') }, 'daily', quiet), false);
});
