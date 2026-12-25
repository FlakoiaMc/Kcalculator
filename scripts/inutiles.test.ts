/** Ce qui ne sert plus s'enlève (CLAUDE.md) : une classe que personne ne nomme, un export que seul son essai connaît. */
import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';

const read = (pattern: string | string[]) => new Map(globSync(pattern).map((file) => [file.replaceAll('\\', '/'), readFileSync(file, 'utf8')]));
const src = read('src/**/*.{ts,tsx}');

test('chaque classe CSS est nommée par un composant', () => {
  // `styles[tone]` : le nom est alors un mot écrit quelque part, 'primary', ou son début, « protein » pour `${key}Icon`.
  const words = new Set([...src.values()].flatMap((text) => [...text.matchAll(/['"`]([\w-]+)['"`]|\b(\w+):/g)].map(([, quoted, key]) => quoted ?? key)));
  const unused = [...read('src/**/*.module.css')].flatMap(([css, text]) => {
    const names = new Set([...text.replace(/\/\*.*?\*\/|'[^']*'/gs, '').replace(/\{[^{}]*\}/g, '{}').matchAll(/\.([A-Za-z_][\w-]*)/g)].map(([, name]) => name!));
    for (const [file, code] of src)
      for (const [, alias, path] of code.matchAll(/import (\w+) from '([^']+\.module\.css)'/g)) {
        if (join(dirname(file), path!).replaceAll('\\', '/') !== css) continue;
        for (const [, name] of code.matchAll(new RegExp(`\\b${alias}\\.(\\w+)`, 'g'))) names.delete(name!);
        for (const [, inside] of code.matchAll(new RegExp(`\\b${alias}\\[([^\\]]+)\\]`, 'g'))) {
          const end = /\}(\w*)`$/.exec(inside!)?.[1] ?? '';
          for (const name of names) if (name.endsWith(end) && words.has(name.slice(0, name.length - end.length))) names.delete(name);
        }
      }
    return [...names].map((name) => `${css} : .${name}`);
  });
  assert.deepEqual(unused, []);
});

test('chaque export sert à l’appli ou à un script, pas seulement à son essai', () => {
  const code = [...src, ...read(['scripts/**/*.ts', '*.ts'])].filter(([file]) => !/\.(test|fixture)\.ts$/.test(file));
  const counts = new Map<string, number>();
  for (const [, text] of code) for (const [word] of text.matchAll(/\w+/g)) counts.set(word, (counts.get(word) ?? 0) + 1);
  const tools = ['openNode', 'readsLeft', 'cpuMs']; // faits pour les essais
  const unused = code.flatMap(([file, text]) =>
    [...text.matchAll(/^export (?:async )?(?:function|const|let|class|type|interface) (\w+)/gm)]
      .filter(([, name]) => counts.get(name!) === 1 && !tools.includes(name!)) // sa déclaration, et rien d'autre
      .map(([, name]) => `${file} : ${name}`),
  );
  assert.deepEqual(unused, []);
});
