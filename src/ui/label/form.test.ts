import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiLabel } from '../../core/ai.ts';
import { blankForm, fillForm, labelDoubt } from './form.ts';

const label: AiLabel = {
  ...{ statut: 'ok', nom: 'Barre céréales', marque: 'Marque test', base: '100g', kcal: 250, kj: 1046 },
  ...{ proteines: 10, glucides: 30, lipides: 10, sucres: 12, fibres: null, sel: 0.5 },
};

test('I15 une valeur absente de l’étiquette reste inconnue, jamais zéro', () => {
  const form = fillForm(blankForm(), label);
  assert.equal(form.values.fiber, null);
  assert.equal(form.name, 'Barre céréales Marque test');
  assert.equal(labelDoubt(form), null);
});

test('I15 des kilojoules seuls donnent leurs calories', () => {
  assert.equal(fillForm(blankForm(), { ...label, kcal: null }).values.kcal, 250);
});

test('P5 des kilojoules recopiés comme calories sont reconnus', () => {
  assert.equal(labelDoubt(fillForm(blankForm(), { ...label, kcal: 1046, kj: 250 }))?.kcal, 250);
  assert.match(labelDoubt(fillForm(blankForm(), { ...label, kj: 2000 }))!.text, /kilojoules et les calories/);
});

test('I15 un produit connu garde son nom, sa base et ce que l’étiquette ne dit pas', () => {
  const known = { id: 1, source: 'off', brand: null, basis: 'g', values: { ...blankForm().values, fiber: 3, kcal: 1 } } as const;
  const form = { ...blankForm(), known, name: 'Connu', values: { ...blankForm().values, fiber: 3, kcal: 1 } };
  const filled = fillForm(form, { ...label, base: '100ml' });
  assert.deepEqual([filled.name, filled.basis, filled.values.fiber, filled.values.kcal], ['Connu', 'g', 3, 250]);
});
