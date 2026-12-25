import assert from 'node:assert/strict';
import { test } from 'node:test';
import { INGREDIENT_COLUMNS, readIngredients, readRecipes, RECIPE_COLUMNS } from './tables.ts';

const ingredients = (...lines: string[]) => readIngredients([INGREDIENT_COLUMNS, ...lines].join('\n'));
const recipes = (...lines: string[]) => readRecipes([RECIPE_COLUMNS, ...lines].join('\r\n'));
const GARLIC = 'garlic;Ail;ail;11000;11000;;5;bulb=50;1;;ail';

test('R9 une ligne d’ingredients.csv : vide se lit null, une mesure se nomme, les accents restent', () => {
  assert.deepEqual(ingredients('aubergine;Aubergine;aubergine;20053;20002;;300;;0;Aubergine;aubergine', GARLIC), [
    {
      key: 'aubergine', name: 'Aubergine', base: 'aubergine', raw: '20053', served: '20002', ml: null, piece: 300, measures: {},
      cupboard: false, season: 'Aubergine', fodmap: 'aubergine',
    },
    {
      key: 'garlic', name: 'Ail', base: 'ail', raw: '11000', served: '11000', ml: null, piece: 5, measures: { bulb: 50 },
      cupboard: true, season: null, fodmap: 'ail',
    },
  ]);
});

test('R9 plusieurs mesures se séparent d’une virgule, sous le mot que la quantité emploie', () => {
  const [food] = ingredients('tomato;Tomate;tomate;1;1;1.1;;cans=400, slices=20;0;;');
  assert.deepEqual([food!.ml, food!.measures], [1.1, { tin: 400, slice: 20 }]);
});

test('R9 une ligne de recettes.csv ; une durée inconnue est null', () => {
  assert.deepEqual(recipes('53006;Moussaka;4;30;plat', '', '# à revoir', '52772;Poulet teriyaki;4;;plat'), [
    { id: '53006', title: 'Moussaka', portions: 4, minutes: 30, kind: 'plat' },
    { id: '52772', title: 'Poulet teriyaki', portions: 4, minutes: null, kind: 'plat' },
  ]);
});

test('R9 chaque ligne fautive est citée avec son numéro et sa raison, toutes à la fois', () => {
  const faulty: [string, RegExp][] = [
    ['garlic;Ail;ail;11000', /4 colonnes au lieu de 11/],
    ['Garlic;Ail;ail;11000;11000;;5;;1;;', /cle « Garlic » : en minuscules/],
    ['garlic;;ail;11000;11000;;5;;1;;', /nom vide/],
    ['garlic;Ail;;11000;11000;;5;;1;;', /base vide/],
    ['garlic;Ail;ail;11000;ail cuit;;5;;1;;', /servi « ail cuit »/],
    ['garlic;Ail;ail;11000;11000;;5,5;;1;;', /piece « 5,5 »/],
    ['garlic;Ail;ail;11000;11000;0;5;;1;;', /ml « 0 »/],
    ['garlic;Ail;ail;11000;11000;;5;bulb;1;;', /mesures « bulb »/],
    ['garlic;Ail;ail;11000;11000;;5;bulb=beaucoup;1;;', /mesures « bulb=beaucoup »/],
    ['garlic;Ail;ail;11000;11000;;5;;oui;;', /placard « oui »/],
  ];
  assert.throws(
    () => ingredients(GARLIC, ...faulty.map(([line]) => line), GARLIC),
    ({ message }: Error) => {
      const said = message.split('\n');
      assert.equal(said.length, faulty.length + 1);
      for (const [i, [, reason]] of faulty.entries()) {
        assert.match(said[i]!, new RegExp(`^ingredients.csv, ligne ${i + 3} : `));
        assert.match(said[i]!, reason);
      }
      assert.match(said.at(-1)!, /ligne 13 : garlic est déjà ligne 2/);
      return true;
    },
  );
  assert.throws(() => recipes('53006;Moussaka;4;30;gratin'), /recettes.csv, ligne 2 : genre « gratin »/);
  assert.throws(() => recipes('53006;Moussaka;0;30;plat'), /portions « 0 »/);
  assert.throws(() => recipes('53006;Moussaka;4;1 h;plat'), /minutes « 1 h »/);
  assert.throws(() => recipes('Moussaka;Moussaka;4;30;plat'), /id « Moussaka »/);
  assert.throws(() => readRecipes('id;titre\n'), /en-tête/);
});
