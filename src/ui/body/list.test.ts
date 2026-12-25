import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keptPhotos, readBodyPhotos } from '../../db/analysis.ts';
import { openSchema } from '../../db/migrate.ts';
import { openNode } from '../../db/node.ts';
import { insertPhoto, movePhoto, nearest, pairOf, removePhoto } from './list.ts';

test('S2 le poids d’une photo : la pesée la plus proche et son jour, à sept jours au plus, sinon rien', () => {
  const list = [{ day: '2026-12-01', kg: 82 }, { day: '2026-12-10', kg: 81 }, { day: '2026-12-14', kg: 80 }];
  const nearestKg = (days: typeof list, day: string) => nearest(days, day)?.kg ?? null;
  assert.deepEqual(nearest(list, '2026-12-13'), { day: '2026-12-14', kg: 80 });
  assert.equal(nearestKg(list, '2026-12-12'), 81); // à égale distance, celle d'avant
  assert.equal(nearestKg(list, '2026-12-21'), 80);
  assert.equal(nearestKg(list, '2026-12-22'), null);
  assert.equal(nearestKg(list, '2026-11-24'), 82);
  assert.equal(nearestKg([], '2026-12-13'), null);
});

test('D12 une photo de progression se range à sa date, change de jour, se retire ; le ménage garde celles de la liste', async () => {
  const db = openNode();
  await openSchema(db);
  assert.deepEqual(await readBodyPhotos(db), []);
  await insertPhoto(db, { day: '2026-12-24', file: 'b.jpg' });
  await insertPhoto(db, { day: '2026-10-01', file: 'a.jpg' });
  assert.deepEqual((await readBodyPhotos(db)).map(({ file }) => file), ['a.jpg', 'b.jpg']);
  assert.deepEqual((await keptPhotos(db)).toSorted(), ['a.jpg', 'b.jpg']);
  await movePhoto(db, 'a.jpg', '2026-12-25');
  assert.deepEqual(await readBodyPhotos(db), [{ day: '2026-12-24', file: 'b.jpg' }, { day: '2026-12-25', file: 'a.jpg' }]);
  await removePhoto(db, 'b.jpg');
  assert.deepEqual(await keptPhotos(db), ['a.jpg']);
});

test('S2 deux photos face à face : les extrêmes d’abord, puis celles choisies, jamais deux fois la même', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((file, i) => ({ file, day: `2026-12-0${i + 1}` })) as [never, never, never];
  assert.deepEqual(pairOf([], {}), { left: undefined, right: undefined });
  assert.deepEqual(pairOf([a], {}), { left: undefined, right: a });
  assert.deepEqual(pairOf([a, b, c], {}), { left: a, right: c });
  assert.deepEqual(pairOf([a, b, c], { left: 'b' }), { left: b, right: c });
  assert.deepEqual(pairOf([a, b, c], { left: 'c' }), { left: c, right: b });
  assert.deepEqual(pairOf([a, b, c], { left: 'partie', right: 'a' }), { left: b, right: a });
});
