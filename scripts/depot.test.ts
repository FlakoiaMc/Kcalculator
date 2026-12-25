/** Ce qui ne doit jamais partir avec le dépôt (CLAUDE.md, règle 7) : une clé, un chemin personnel, une adresse. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const git = (args: readonly string[], cwd?: string) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1e8 });
// Depuis une copie rangée dans .cache/, c'est le vrai dossier qu'on regarde : le seul que git enverra.
const root = git(['rev-parse', '--show-toplevel']).trim();
const files = git(['ls-files', '-co', '--exclude-standard', '-z'], root)
  .split('\0')
  .filter((file) => file && !/\.(sqlite|png|jpe?g|webp|wasm|ico)$|^package-lock\.json$/.test(file) && existsSync(join(root, file)));

const NEVER: Record<string, RegExp> = {
  'une clé Claude': /sk-ant-[\w-]{30,}/,
  'un jeton GitHub': /\b(?:gh[pousr]_\w{30,}|github_pat_\w{30,})/,
  'une clé AWS': /\bAKIA[0-9A-Z]{16}\b/,
  'une clé privée': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  'un chemin personnel': /[A-Za-z]:[\\/]+Users[\\/]+\w|\/(?:home|Users)\/[a-z]\w*\//,
  'une adresse e-mail': /\b[\w.+-]+@(?!example\.|users\.noreply\.github\.com|anthropic\.com)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i,
};

test('règle 7 : le dépôt ne contient ni clé, ni chemin personnel, ni adresse', () => {
  assert.ok(files.length > 100, 'la liste des fichiers est vide : cet essai ne verrait rien');
  const found = files.flatMap((file) => {
    const text = readFileSync(join(root, file), 'utf8');
    // Le fichier, et ce qu'il contient en mots : jamais la clé elle-même, qui partirait dans la sortie.
    return Object.entries(NEVER).flatMap(([what, pattern]) => (pattern.test(text) ? [`${file} : ${what}`] : []));
  });
  assert.deepEqual(found, []);
});
