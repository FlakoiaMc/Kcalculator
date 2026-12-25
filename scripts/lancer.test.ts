/** Ce que `essai` et `verif` montrent d'un passage qui échoue. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failures } from './lancer.ts';

const RUN = `
Running 3 tests using 2 workers

  ok 1 [chromium] › repas.spec.ts:10:1 › J3 ma part (2.1s)
  x  2 [chromium] › repas.spec.ts:20:1 › J35 un aliment (5.0s)
  x  3 [chromium] › ajouter.spec.ts:30:1 › A18 deux groupes (5.0s)
`;

test('un passage fini nomme d’abord tous les essais cassés, puis leurs détails', () => {
  const details = '\n\n  1) [chromium] › repas.spec.ts:20:1 › J35 un aliment\n\n    Error: vu 171\n\n';
  const names = '  2 failed\n    [chromium] › repas.spec.ts:20:1 › J35 un aliment\n    [chromium] › ajouter.spec.ts:30:1 › A18 deux groupes\n  1 passed (9s)\n';
  const shown = failures(RUN + details + names);
  assert.ok(shown.startsWith('  2 failed'), shown);
  assert.match(shown, /vu 171/);
  assert.doesNotMatch(shown, /J3 ma part/);
});

test('arrêté en route, il nomme ceux qui avaient déjà cassé', () => {
  const shown = failures(`${RUN}\nArrêté après 4 minutes.`);
  assert.deepEqual(shown.split('\n').map((line) => /J35|A18|Arrêté/.exec(line)?.[0]), ['J35', 'A18', 'Arrêté']);
});

test('jamais parti, il dit tout ce qu’il sait', () => {
  assert.equal(failures('Error: Cannot find module\n'), 'Error: Cannot find module\n');
});
