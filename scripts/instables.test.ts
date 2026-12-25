import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readReport, remember, sortFailures, type Report } from './instables.ts';

const report = (...tests: [title: string, line: number, status: string, project?: string][]): Report => ({
  suites: [
    {
      title: 'kit.spec.ts',
      file: 'kit.spec.ts',
      specs: [],
      suites: [
        {
          title: 'champs',
          file: 'kit.spec.ts',
          specs: tests.map(([title, line, status, projectName = 'galerie']) => ({ title, file: 'kit.spec.ts', line, tests: [{ projectName, status }] })),
        },
      ],
    },
  ],
});

test('un rapport de Playwright se lit essai par essai, avec ses groupes ; un essai sauté ne compte pas', () => {
  assert.deepEqual(readReport(report(['nombre', 12, 'expected'], ['texte', 20, 'unexpected', 'webkit'], ['heure', 30, 'skipped'])), [
    { name: '[galerie] kit › champs › nombre', project: 'galerie', where: 'kit.spec.ts:12', ok: true },
    { name: '[webkit] kit › champs › texte', project: 'webkit', where: 'kit.spec.ts:20', ok: false },
  ]);
});

test('rejoué au calme : jamais vert, il est cassé ; vert au moins une fois, il est instable', () => {
  const failed = readReport(report(['nombre', 12, 'unexpected'], ['texte', 20, 'unexpected']));
  const replay = readReport(report(['nombre', 12, 'unexpected'], ['nombre', 12, 'unexpected'], ['texte', 20, 'expected'], ['texte', 20, 'unexpected']));
  const { broken, unstable } = sortFailures(failed, replay);
  assert.deepEqual(broken.map(({ name }) => name), ['[galerie] kit › champs › nombre']);
  assert.deepEqual(unstable.map(({ name, passed, of }) => [name, passed, of]), [['[galerie] kit › champs › texte', 1, 2]]);
});

test('un essai cassé que rien n’a pu rejouer reste cassé', () => {
  const failed = readReport(report(['nombre', 12, 'unexpected']));
  assert.equal(sortFailures(failed, []).broken.length, 1);
});

test('la mémoire garde la date de chaque vérification où l’essai a été instable, sans toucher à l’ancienne', () => {
  const before = { texte: ['2026-12-24'] };
  assert.deepEqual(remember(before, ['texte', 'nombre'], '2026-12-25'), { texte: ['2026-12-24', '2026-12-25'], nombre: ['2026-12-25'] });
  assert.deepEqual(before, { texte: ['2026-12-24'] });
});
