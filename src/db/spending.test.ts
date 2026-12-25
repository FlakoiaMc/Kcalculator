import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openSchema } from './migrate.ts';
import { openNode } from './node.ts';
import { hasSpent, recordCall, spendingSince } from './spending.ts';

const D = '2026-12-25';
const at = `${D}T11:30:00.000Z`;

test('I19 un appel garde son jour, ses jetons et son prix du jour, et rien d’autre', async () => {
  const db = openNode();
  await openSchema(db);
  assert.equal(await hasSpent(db), false);
  await recordCall(db, { day: D, at, purpose: 'photo', model: 'claude-sonnet-5-6-20261101', input: 3000, output: 800 });
  assert.equal(await hasSpent(db), true);
  assert.deepEqual(await db.all('SELECT * FROM ai_call'), [
    { id: 1, day: D, at, purpose: 'photo', model: 'claude-sonnet-5-6-20261101', input_tokens: 3000, output_tokens: 800, usd: 0.014 },
  ]);
});

test('I19 les appels se comptent par jour et par usage ; un prix inconnu se compte à part, jamais zéro', async () => {
  const db = openNode();
  await openSchema(db);
  const call = (day: string, purpose: string, model: string) => recordCall(db, { day, at, purpose, model, input: 1_000_000, output: 0 });
  await call('2026-12-18', 'photo', 'claude-opus-5-6');
  await call(D, 'photo', 'claude-opus-5-6');
  await call(D, 'photo', 'claude-inconnu');
  await call(D, 'text', 'claude-haiku-5-5');
  assert.equal((await db.get<{ usd: null }>("SELECT usd FROM ai_call WHERE model = 'claude-inconnu'"))!.usd, null);
  assert.deepEqual(await spendingSince(db, '2026-12-19'), [
    { day: D, purpose: 'photo', calls: 2, usd: 4, unknown: 1 },
    { day: D, purpose: 'text', calls: 1, usd: 0.1, unknown: 0 },
  ]);
});
