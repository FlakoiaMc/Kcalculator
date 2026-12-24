import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasValidKey, isStoreCode, normalizeBarcode } from './barcode.ts';

test('P2 un code se normalise à 8 ou 13 chiffres', () => {
  const cases: [string, string | null][] = [
    ['3017620422003', '3017620422003'],
    ['03017620422003', '3017620422003'], // GTIN-14
    ['049000028904', '0049000028904'], // UPC-A
    ['0000096385074', '96385074'],
    ['96385074', '96385074'],
    ['00000123', '00000123'],
    [' 3 017620 422003\n', '3017620422003'],
    ['1234567', null],
    ['13017620422003', null],
    ['00000000', null],
    ['30176204A2003', null],
    ['', null],
  ];
  for (const [raw, code] of cases) assert.equal(normalizeBarcode(raw), code, raw);
});

test('P2 treize chiffres commençant par 2 : code propre au magasin', () => {
  assert.equal(isStoreCode('2123456012345'), true);
  assert.equal(isStoreCode('20123451'), false);
  assert.equal(isStoreCode('3017620422003'), false);
});

test('P2 la clé de contrôle trahit un chiffre faux ou deux chiffres échangés', () => {
  for (const code of ['3017620422003', '96385074', '0049000028904']) assert.equal(hasValidKey(code), true, code);
  for (const code of ['3017620422004', '3017620422030', '96385075']) assert.equal(hasValidKey(code), false, code);
});
