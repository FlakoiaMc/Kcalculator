import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fmtUsd, priceOf, spendingDays, totalOf, usdText } from './pricing.ts';

test('I19 le prix suit le tarif du modèle, entrée et sortie, en dollars', () => {
  assert.equal(priceOf('claude-opus-5-6', 1_000_000, 1_000_000), 24);
  assert.equal(priceOf('claude-sonnet-5-6', 3000, 800), (3000 * 2 + 800 * 10) / 1e6);
  assert.equal(priceOf('claude-haiku-5-5', 1_000_000, 100_000), 0.15);
  assert.equal(priceOf('claude-haiku-5-5', 0, 0), 0);
});

test('I19 le modèle rendu avec sa date garde son tarif ; un modèle inconnu n’a pas de prix', () => {
  assert.equal(priceOf('claude-opus-5-6-20261101', 1_000_000, 0), 4);
  for (const model of ['claude-opus-5-60', 'claude-opus-6', 'claude-opus-5-6-rapide', '']) assert.equal(priceOf(model, 1000, 1000), null, model);
});

test('I19 un prix s’écrit au centime ; moins d’un centime n’est pas zéro ; inconnu donne « ? »', () => {
  assert.deepEqual([0.42, 0.4, 12, 1234.5, 0.01].map(fmtUsd), ['0,42\u00a0$', '0,40\u00a0$', '12,00\u00a0$', '1\u202f234,50\u00a0$', '0,01\u00a0$']);
  assert.equal(fmtUsd(0.0099), '<\u00a00,01\u00a0$');
  assert.equal(fmtUsd(0), '0\u00a0$');
  assert.equal(fmtUsd(null), '?');
});

test('I19 un prix inconnu parmi d’autres : le total est « au moins » ; seul, ou devant moins d’un centime : « ? »', () => {
  assert.equal(usdText({ usd: 0.42, calls: 3, unknown: 0 }), '0,42\u00a0$');
  assert.equal(usdText({ usd: 0.42, calls: 3, unknown: 1 }), 'au moins 0,42\u00a0$');
  assert.equal(usdText({ usd: 0, calls: 2, unknown: 2 }), '?');
  assert.equal(usdText({ usd: 0.004, calls: 2, unknown: 1 }), '?');
});

test('I19 un jour par barre jusqu’à aujourd’hui, vide compris, et ses appels par usage', () => {
  const days = spendingDays(
    [
      { day: '2026-12-25', purpose: 'photo', calls: 2, usd: 0.03, unknown: 0 },
      { day: '2026-12-25', purpose: 'check', calls: 1, usd: 0, unknown: 1 },
      { day: '2026-12-01', purpose: 'text', calls: 9, usd: 5, unknown: 0 },
    ],
    7,
    '2026-12-25',
  );
  assert.equal(days.length, 7);
  assert.deepEqual([days[0]!.day, days[0]!.calls, days[0]!.usd], ['2026-12-19', 0, 0]);
  assert.deepEqual(days[6], { day: '2026-12-25', calls: 3, usd: 0.03, unknown: 1, byPurpose: { photo: 2, check: 1 } });
  assert.deepEqual(totalOf(days), { calls: 3, usd: 0.03, unknown: 1 });
});
