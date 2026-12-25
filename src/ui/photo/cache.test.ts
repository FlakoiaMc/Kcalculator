import assert from 'node:assert/strict';
import { test } from 'node:test';
import { photoCache } from './cache.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve));

test('D12 les photos montrées restent ouvertes jusqu’à la limite ; au-delà, la plus ancienne se ferme, sauf à l’écran', async () => {
  const [opened, closed]: [string[], string[]] = [[], []];
  const take = photoCache(async (name) => (opened.push(name), `blob:${name}`), (url) => closed.push(url), 2);
  const a = take('a'); // reste à l'écran
  take('b').release();
  take('c').release();
  await settle();
  assert.deepEqual(closed, ['blob:b']);
  take('c').release();
  assert.equal(await take('b').url, 'blob:b');
  assert.deepEqual(opened, ['a', 'b', 'c', 'b'], 'c était encore ouverte');
  await settle();
  assert.deepEqual(closed, ['blob:b', 'blob:c'], 'a et b sont à l’écran');
  a.release();
  await settle();
  assert.deepEqual(closed, ['blob:b', 'blob:c'], 'deux ouvertes : c’est permis');
});

test('D12 une photo absente ou illisible vaut null, et se relit la fois suivante', async () => {
  let tries = 0;
  const take = photoCache(async () => (tries++ ? Promise.reject(new Error('illisible')) : null), () => assert.fail());
  assert.equal(await take('a').url, null);
  assert.equal(await take('a').url, null);
  assert.equal(tries, 2);
});

test('D12 une photo encore ouverte se rend tout de suite ; pas avant, ni une fois fermée', async () => {
  const take = photoCache(async (name) => `blob:${name}`, () => {}, 1);
  const a = take('a');
  assert.equal(take.ready('a'), undefined);
  await settle();
  assert.equal(take.ready('a'), 'blob:a');
  a.release();
  take('b').release();
  assert.equal(take.ready('a'), 'blob:a', 'l’écran qui revient la reprend avant qu’elle se ferme');
  await settle();
  assert.equal(take.ready('a'), undefined);
});
