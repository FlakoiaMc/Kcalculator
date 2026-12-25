import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { RecipeTables } from '../../../recipes/tables.ts';
import { pictureKey } from './season.ts';

const tables = JSON.parse(readFileSync('public/recettes.json', 'utf8')) as RecipeTables;

test('R7 A19 un fruit ou un légume du mois a l’image du même ingrédient, et non celle d’un de ses jus ou d’un surgelé', () => {
  const wanted = {
    ...{ Poireau: 'leek', Carotte: 'carrot', Épinard: 'spinach', Pomme: 'apples' },
    ...{ Pêche: 'peaches', 'Petit pois': 'peas', Radis: 'radish', Tomate: 'tomato' },
  };
  for (const [name, key] of Object.entries(wanted)) assert.equal(pictureKey(name, tables), key, name);
});

test('R7 A19 sans saison dans la table, son nom suffit ; inconnu d’elle, son dessin', () => {
  assert.equal(pictureKey('Ail', tables), 'garlic');
  assert.equal(pictureKey('Orange', tables), 'orange');
  assert.equal(pictureKey('Kaki', tables), null);
});
