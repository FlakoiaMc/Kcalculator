import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiLine } from '../../core/ai.ts';
import type { EntryLine, FoodUnit } from '../../core/types.ts';
import { describe } from './describe.ts';

const line = (change: Partial<EntryLine>): EntryLine => ({
  ...{ id: 1, entry_id: 1, position: 0, food_id: 1, barcode: null, from_food_id: null, name: 'Riz blanc, cuit', basis: 'g', origin: 'seen' },
  ...{ quantity: 150, unit_label: 'g', unit_amount: 1 },
  ...{ kcal: 155, protein: 3, carbs: 34, fat: 0, fiber: null, sugars: 0, salt: 0 },
  ...change,
});
const answer = (change: Partial<AiLine>): AiLine => ({
  ...{ ligne: 1, nom: 'riz complet', termes: [], alternatives: [], marque: '', etat: 'cuit' },
  ...{ quantite: 200, unite: 'g', grammes: 200, origine: 'donnee' },
  ...change,
});
/** Les espaces insécables se lisent mal dans un essai. */
const plain = (value: unknown) => JSON.parse(JSON.stringify(value).replace(/[\u00a0\u202f]/g, ' '));

test('I14 chaque différence dit l’avant et l’après en clair', () => {
  const [riz, complet] = [line({}), answer({})];
  const said = (kind: 'kept' | 'changed' | 'added' | 'removed', before: EntryLine | null, after: AiLine | null) =>
    plain(describe({ kind, line: before, answer: after, checked: true }));
  assert.deepEqual(said('changed', riz, complet), { label: 'Changée', before: 'Riz blanc, cuit, 150 g', after: 'Riz complet, 200 g' });
  // Le même aliment garde sa fiche et ses mesures : l'après montre ce qui sera noté, pas les mots de l'IA.
  const egg = line({ name: 'Oeuf cru', quantity: 2, unit_label: 'œuf', unit_amount: 50 });
  const units: FoodUnit[] = [{ label: 'œuf', kind: 'piece', amount: 50, position: 0, origin: 'reference' }];
  const three = answer({ nom: 'œuf', etat: 'cru', quantite: 3, unite: 'piece', grammes: 165 });
  assert.equal(plain(describe({ kind: 'changed', line: egg, answer: three, checked: true }, units)).after, 'Oeuf cru, 3 × œuf · 150 g');
  assert.deepEqual(said('kept', riz, complet), { label: 'Gardée', before: 'Riz blanc, cuit, 150 g', after: null });
  assert.deepEqual(said('removed', riz, null), { label: 'Retirée', before: 'Riz blanc, cuit, 150 g', after: null });
  const oil = answer({ ligne: 0, nom: 'huile d’olive', quantite: 2, unite: 'cuillere_a_soupe', grammes: 20 });
  assert.deepEqual(said('added', null, oil), { label: 'Ajoutée', before: null, after: 'Huile d’olive, 2 × cuillère à soupe · 20 g' });
  const milk = answer({ nom: 'lait', marque: 'Lactel', quantite: 200, unite: 'ml', grammes: 206 });
  assert.equal(said('added', null, milk).after, 'Lait, Lactel, 200 ml · 206 g');
  assert.equal(said('added', null, answer({ nom: 'pain', quantite: 0, unite: 'tranche', grammes: 30 })).after, 'Pain, 30 g');
});
