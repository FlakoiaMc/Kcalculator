import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blankFood, correctionProblem, doubtOf, draftOf, foodProblem, inputOf } from './foodForm.ts';
import { check } from './quality.ts';
import type { Food, FoodInput } from './types.ts';

const EMPTY = { kcal: null, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null };
const food = (part: Partial<FoodInput>): FoodInput => ({ name: 'Pain maison', basis: 'g', unit: null, family: null, ...EMPTY, ...part });
const field = (part: Partial<FoodInput>) => foodProblem(food(part))?.field;

test('A12 seul le nom est obligatoire', () => {
  assert.equal(foodProblem(food({})), null);
  assert.equal(field({ name: '  ' }), 'name');
});

test('A12 pour 100 : 902 kcal et 100 g par macro au plus', () => {
  for (const basis of ['g', 'ml'] as const) {
    assert.equal(foodProblem(food({ basis, kcal: 902, protein: 100, carbs: 100, fat: 100 })), null);
    assert.equal(field({ basis, kcal: 902.1 }), 'kcal');
    for (const macro of ['protein', 'carbs', 'fat'] as const) assert.equal(field({ basis, [macro]: 100.1 }), macro);
  }
  assert.equal(foodProblem(food({ kcal: 1046 }))!.text, 'Calories : 902\u00a0kcal au plus pour 100\u00a0g.');
  assert.equal(foodProblem(food({ basis: 'ml', fat: 120 }))!.text, 'Lipides : 100\u00a0g au plus pour 100\u00a0ml.');
});

test('A12 à la pièce : 5 000 kcal et 500 g par macro au plus', () => {
  assert.equal(foodProblem(food({ basis: 'piece', kcal: 5000, protein: 500, carbs: 500, fat: 500 })), null);
  assert.equal(field({ basis: 'piece', carbs: 501 }), 'carbs');
  assert.equal(foodProblem(food({ basis: 'piece', kcal: 5001 }))!.text, 'Calories : 5\u202f000\u00a0kcal au plus pour 1\u00a0pièce.');
});

test('A12 une mesure a un nom et un poids, et ne remplace pas l’unité de base', () => {
  assert.equal(foodProblem(food({ unit: { label: 'tranche', amount: 30 } })), null);
  for (const label of ['', ' ', 'g', 'ML', 'pièce', 'Piece']) assert.equal(field({ unit: { label, amount: 30 } }), 'unit', label);
  assert.equal(field({ unit: { label: 'tranche', amount: 0 } }), 'unit');
  assert.equal(field({ unit: { label: 'tranche', amount: 5001 } }), 'unit');
  assert.equal(field({ basis: 'piece', unit: { label: 'boîte', amount: 101 } }), 'unit');
});

test('A12 un champ vide reste inconnu, une mesure vide n’existe pas', () => {
  assert.deepEqual(inputOf(blankFood('Pain maison')), food({}));
  const half = { ...blankFood('Pain'), unit: { label: 'tranche', amount: null } };
  assert.equal(foodProblem(inputOf(half))?.field, 'unit');
});

test('A12 modifier reprend toute la fiche, valeurs non affichées comprises', () => {
  const found = { ...food({ kcal: 250, salt: 1.2 }), id: 7, source: 'personal' } as unknown as Food;
  const unit = { label: 'tranche', amount: 30, kind: 'autre', position: 0, origin: 'user' } as const;
  assert.deepEqual(inputOf(draftOf(found, [unit])), food({ kcal: 250, salt: 1.2, unit: { label: 'tranche', amount: 30 } }));
  assert.equal(inputOf(draftOf(found, [])).unit, null);
});

test('S17 la famille est facultative ; choisie, elle suit la fiche, et la modifier la reprend', () => {
  assert.equal(foodProblem(inputOf(blankFood('Pain maison'))), null);
  assert.equal(inputOf({ ...blankFood('Pain maison'), family: 'whole_grain' }).family, 'whole_grain');
  const found = { ...food({}), id: 7, source: 'personal', family: 'whole_grain' } as unknown as Food;
  assert.equal(inputOf(draftOf(found, [])).family, 'whole_grain');
  // Une saisie laissée là par une version qui ne la connaissait pas (D4).
  const { family, ...old } = blankFood('Pain maison');
  assert.equal(inputOf(old as ReturnType<typeof blankFood>).family, null);
});

/** Un produit porte le motif trouvé à sa lecture ; les autres fiches se jugent sur leurs valeurs. */
const judged = (part: Partial<Food>) => {
  const values = { ...EMPTY, ...part };
  return doubtOf({ source: 'off', basis: 'g', quality_note: check(values).join(', ') || null, corrections: 0, ...values });
};
const bar = { protein: 10, carbs: 30, fat: 10 }; // 250 kcal
const nb = (text: string) => text.replaceAll('_', '\u00a0').replaceAll('~', '\u202f');

test('P5 des kilojoules pris pour des calories : la valeur divisée par 4,184 est proposée', () => {
  const doubt = judged({ ...bar, kcal: 1046 });
  assert.deepEqual(doubt, { text: nb('1~046_kcal, ce sont sans doute des kilojoules : 250_kcal ?'), kcal: 250 });
});

test('P5 le motif se lit en clair, un par anomalie', () => {
  assert.equal(judged({ ...bar, kcal: 250 }), null);
  assert.equal(judged({ ...bar, kcal: 400 })!.text, nb('Les macros donnent 250_kcal, la fiche en annonce 400.'));
  assert.equal(judged({ ...bar, kcal: 250, sugars: 35 })!.text, 'Plus de sucres que de glucides.');
  assert.equal(judged({ carbs: 5, fat: 1 })!.text, 'Il manque : calories, protéines.');
  assert.equal(judged({ kcal: 950, protein: 120, carbs: 1, fat: 1 })!.text.split('. ')[0], nb('Protéines : plus de 100_g pour 100_g'));
});

test('P5 un champ vide ne rend pas douteuse une fiche personnelle ; à la pièce, seuls comptent les sucres et l’énergie', () => {
  assert.equal(judged({ source: 'personal', kcal: 250 }), null);
  const pizza = { source: 'personal', basis: 'piece', protein: 40, carbs: 120, fat: 30 } as const; // 910 kcal
  assert.equal(judged({ ...pizza, kcal: 920 }), null);
  assert.match(judged({ ...pizza, kcal: 400 })!.text, /^Les macros donnent 910/);
});

test('P5 Ciqual, contrôlée à l’import, ne porte jamais de badge ; une valeur estimée en porte un jusqu’à sa correction', () => {
  assert.equal(judged({ source: 'ciqual', kcal: 300, protein: 0, carbs: 0, fat: 0 }), null);
  const guessed = { ...bar, kcal: 250, quality_note: 'valeur estimée' };
  assert.equal(judged(guessed)!.text, 'Valeur estimée par Open Food Facts.');
  assert.equal(judged({ ...guessed, corrections: 1 }), null);
});

test('P5 une bière n’est pas douteuse : son motif, écrit à la lecture, tient compte de l’alcool ; la corriger n’y change rien', () => {
  const beer = { kcal: 45, protein: 0.5, carbs: 3.5, fat: 0, quality_note: null };
  assert.equal(judged(beer), null);
  assert.equal(judged({ ...beer, protein: 0.4, corrections: 1 }), null);
  assert.equal(judged({ ...beer, sugars: 5, corrections: 1 })!.text, 'Plus de sucres que de glucides.');
});

test('P5 une fiche corrigée se juge sur ses nouvelles valeurs', () => {
  const wrong = { ...bar, quality_note: 'kcal 400 contre 250 calculées', corrections: 1 };
  assert.equal(judged({ ...wrong, kcal: 250 }), null);
  assert.match(judged({ ...wrong, kcal: 500 })!.text, /^Les macros donnent/);
});

test('P5 les motifs propres à l’emballage se lisent aussi en clair', () => {
  const said = (quality_note: string) => judged({ ...bar, kcal: 250, quality_note })!.text;
  assert.equal(said('saturés > lipides'), "Plus d'acides gras saturés que de lipides.");
  assert.equal(said('kJ et kcal incompatibles'), 'Les kilojoules et les calories ne concordent pas.');
  assert.equal(said('satures hors de 0..100'), nb('Acides gras saturés : plus de 100_g pour 100_g.'));
});

test('P6 seule une valeur changée est bornée : corriger les protéines ne bute pas sur des kilojoules d’origine', () => {
  const original = { ...EMPTY, ...bar, kcal: 1046 };
  assert.equal(correctionProblem(food({ ...original, protein: 12 }), original, []), null);
  assert.equal(correctionProblem(food({ ...original, protein: 120 }), original, [])!.field, 'protein');
  assert.equal(correctionProblem(food({ ...original, kcal: 1050 }), original, [])!.field, 'kcal');
});

test('P6 une mesure ajoutée ne remplace pas celle de la fiche', () => {
  const problem = (label: string) => correctionProblem(food({ unit: { label, amount: 30 } }), EMPTY, ['part (30 g)', 'œuf']);
  assert.equal(problem('Oeuf')!.text, '« Oeuf » existe déjà : donne un autre nom à la mesure.');
  assert.equal(problem('tranche'), null);
});
