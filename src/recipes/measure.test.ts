import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Ingredient } from '../core/dish.ts';
import { gramsOf, missingFor } from './measure.ts';

const NOTHING: Ingredient = {
  key: 'x', name: 'X', base: 'x', raw: '1', served: '1', ml: null, piece: null, measures: {}, cupboard: false, season: null, fodmap: null,
};
const make = (some: Partial<Ingredient>): Ingredient => ({ ...NOTHING, ...some });
const reads = (food: Ingredient, cases: Record<string, number | null>) => {
  for (const [text, grams] of Object.entries(cases)) {
    const found = gramsOf(text, food);
    assert.equal(found === null ? null : Math.round(found * 100) / 100, grams, `« ${text} »`);
  }
};

test('R9 un poids se lit pour tout aliment : grammes, onces de 28 g, livres de 454 g', () => {
  reads(NOTHING, {
    '400g': 400, '1.5 kg': 1500, '1½ kg': 1500, '250 grams': 250, '2 oz': 56, '8-ounce sliced': 224, '1/2 lb': 227, '2 lbs': 908,
    '1 1/4 oz': 35, '175g/6oz': 175, '650g/1lb 8 oz': 650, '1kg cut into 3cm cubes': 1000, '14 oz jar': 392,
  });
});

test('R9 plusieurs paquets se multiplient ; un poids entre parenthèses est déjà le total', () => {
  reads(NOTHING, {
    '2 x 400g tins': 800, '3 400g cans': 1200, '1 – 14-ounce can': 392, '1 (400g) tin': 400, '4 (650g)': 650,
    '6 tablespoons (85 grams)': 85, '3 rashers (100g) chopped dry-cured': 100,
  });
});

test('R9 un volume a besoin des grammes d’un ml : cuillères de 5 et 15 ml, tasse de 240', () => {
  reads(make({ ml: 1.1 }), {
    '4 tbs': 66, '2 tsp': 11, '1 Tablespoon': 16.5, '1 tblsp': 16.5, '½ cup': 132, '1 1/2 cups': 396, '1-½ cups': 396, '1 and 1/2 cup': 396,
    '100ml': 110, '1 litre': 1100, '1L': 1100, '350ml/12fl': 385, '1 x 300ml': 330, '1 cup (240 milliliters)': 264, '1 pint': 528,
    '½ tsp dissolved in ½ cup warm milk': 2.75, '2 cups chopped': 528,
  });
  reads(make({ piece: 50 }), { '1 tbsp': null, '2 cups': null });
});

test('R9 une pincée fait 0,5 g, « au goût » 1 g, une fourchette son milieu', () => {
  reads(make({ ml: 1, piece: 10 }), {
    Pinch: 0.5, '2 pinches': 1, Dash: 0.5, 'To taste': 1, 'as required': 1, Garnish: 1, 'To serve': 1, Sprinking: 1, 'Grated, to taste': 1,
    '2-3 tbsp': 37.5, '4 - 6': 50, '2-3': 25, '1/2-1': 7.5,
  });
});

test('R9 un compte a besoin du poids d’une pièce, quels que soient sa taille et sa coupe', () => {
  reads(make({ piece: 5, measures: { bulb: 50 } }), {
    '3 cloves chopped': 15, '3 chopped cloves': 15, '1 clove peeled crushed': 5, '2': 10, '1/2': 2.5, '2 large': 10, '1 bulb': 50, '2 Bulbs': 100,
    '1 cut into 1/2-inch cubes': 5, '1 red deseeded and finely sliced, to serve': 5, '1 pounded to 1cm thickness': 5, Half: 2.5, '3rd': 1.67,
    Chopped: 5, 'large piece': 5,
  });
  reads(make({ ml: 1 }), { '2 large': null, '3': null, Chopped: null });
});

test('R9 un mot nommé a besoin de sa mesure, et passe devant la mesure commune', () => {
  reads(make({ ml: 0.9, piece: 100, measures: { tin: 400, juice: 45, zest: 3, small: 60, cup: 30, frying: 20, serve: 300 } }), {
    '1 tin': 400, '2 cans': 800, 'Juice of 1': 45, 'Juice of 1/2': 22.5, 'Zest of 1': 3, 'Zest and juice of 1': 48, 'Juice/Zest of one': 48,
    'Juice of half': 22.5, '3 small': 180, '3 large': 300, '1 small tin': 400, '2 cups': 60, '1 tbsp': 13.5,
    'For frying': 20, '500ml frying': 20, 'to serve': 300,
  });
  // Sans sa mesure, une botte ne vaut ni une pièce ni zéro.
  reads(make({ ml: 1, piece: 100 }), { '1 bunch': null, Handful: null, '2 slices': null, '1 tin': null, '3 Yolkes': null, 'Juice of 1': null, 'For frying': null });
});

test('règle 3 : une quantité vide est inconnue, jamais zéro ; la table peut lui donner un poids', () => {
  reads(make({ ml: 1, piece: 100 }), { '': null, ' ': null });
  reads(make({ measures: { vide: 10 } }), { '': 10 });
});

test('R9 ce qui manque à la table pour lire une quantité se nomme', () => {
  const food = make({ measures: { bulb: 50 } });
  const asked = ['400g', '2 tbsp', '3 large', '1 Bunch', '2 cans', '', 'For frying', '1 bulb'].map((text) => missingFor(text, food));
  assert.deepEqual(asked, [null, 'ml', 'piece', 'bunch=', 'tin=', 'vide=', 'frying=', null]);
});
