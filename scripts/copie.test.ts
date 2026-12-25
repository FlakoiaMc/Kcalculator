/** `npm run essai -- … --seul` : ce que voit un agent qui partage le dossier. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { copyWith } from './copie.ts';

test('la copie a mes fichiers du disque, neufs et effacés compris, et ceux des autres tels qu’enregistrés', () => {
  const before = process.cwd();
  const root = mkdtempSync(join(tmpdir(), 'copie-'));
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=x', '-c', 'user.email=x@example.com', ...args], { cwd: root });
  const write = (path: string, text: string) => (mkdirSync(join(root, path, '..'), { recursive: true }), writeFileSync(join(root, path), text));
  try {
    for (const path of ['moi/a.ts', 'moi/b.ts', 'autre/c.ts']) write(path, 'enregistré');
    git('init', '-q');
    git('add', '-A');
    git('commit', '-qm', 'x');
    write('moi/a.ts', 'changé');
    write('moi/neuf.ts', 'neuf');
    rmSync(join(root, 'moi/b.ts'));
    write('autre/c.ts', 'à moitié écrit');
    process.chdir(root);
    const copy = copyWith(['moi'], '.cache/essai-1');
    const read = (path: string) => (existsSync(join(copy, path)) ? readFileSync(join(copy, path), 'utf8') : null);
    assert.deepEqual(['moi/a.ts', 'moi/neuf.ts', 'moi/b.ts', 'autre/c.ts'].map(read), ['changé', 'neuf', null, 'enregistré']);
    assert.equal(readFileSync(join(root, 'autre/c.ts'), 'utf8'), 'à moitié écrit', 'le dossier partagé ne bouge pas');
  } finally {
    process.chdir(before);
    rmSync(root, { recursive: true, force: true });
  }
});
