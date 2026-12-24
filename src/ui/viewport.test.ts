import assert from 'node:assert/strict';
import { test } from 'node:test';
import { visibleRegion } from './viewport.ts';

test('clavier : fermé, l’appli occupe tout', () => {
  assert.equal(visibleRegion({ full: 844, height: 844, offsetTop: 0, scale: 1 }), null);
});

test('clavier : ouvert, le bas de l’appli s’arrête au clavier', () => {
  assert.deepEqual(visibleRegion({ full: 844, height: 508, offsetTop: 0, scale: 1 }), { top: 0, bottom: 336 });
});

test('clavier : si iOS a décalé la page pour montrer le champ, l’appli suit ce qui se voit', () => {
  assert.deepEqual(visibleRegion({ full: 844, height: 508, offsetTop: 120, scale: 1 }), { top: 120, bottom: 216 });
});

test('clavier : page décalée jusqu’en bas, il reste ouvert', () => {
  assert.deepEqual(visibleRegion({ full: 844, height: 508, offsetTop: 336, scale: 1 }), { top: 336, bottom: 0 });
});

test('clavier : un reste de décalage après la fermeture ne compte pas', () => {
  assert.equal(visibleRegion({ full: 844, height: 820, offsetTop: 24, scale: 1 }), null);
});

test('clavier : un zoom à deux doigts n’est pas un clavier', () => {
  assert.equal(visibleRegion({ full: 844, height: 422, offsetTop: 100, scale: 2 }), null);
});
