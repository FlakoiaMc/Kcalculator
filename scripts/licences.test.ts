/** Ce que l'appli publiée embarque se cite, avec sa licence : public/licences.txt, que l'écran Sources ouvre. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const text = readFileSync('public/licences.txt', 'utf8');
const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: Record<string, string> };
const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version: string }> };

test('D8 licences.txt cite chaque bibliothèque embarquée, à la version installée', () => {
  const missing = Object.keys(dependencies)
    .map((name) => `== ${name} ${packages[`node_modules/${name}`]!.version} ==`)
    .filter((title) => !text.includes(title));
  assert.deepEqual(missing, []);
});

test('D8 licences.txt joint le texte Apache 2.0, que demandent zxing-cpp et SQLite Wasm', () => {
  assert.match(text, /^== zxing-cpp/m);
  assert.match(text, /Apache License\s+Version 2\.0, January 2004/);
  assert.match(text, /4\. Redistribution\.[^]+9\. Accepting Warranty[^]+END OF TERMS AND CONDITIONS/);
});

test('D8 licences.txt nomme la licence des deux bases livrées avec l’appli', () => {
  assert.match(text, /Ciqual[^]+CC BY 4\.0/);
  assert.match(text, /produits_fr\.sqlite[^]+ODbL/);
});

test('D8 licences.txt joint le texte de l’OFL, sous laquelle la police Manrope est embarquée', () => {
  assert.match(text, /^== Manrope ==\s+Copyright 2018 The Manrope Project Authors/m);
  assert.match(text, /SIL OPEN FONT LICENSE Version 1\.1[^]+OTHER DEALINGS IN THE FONT SOFTWARE\./);
});
