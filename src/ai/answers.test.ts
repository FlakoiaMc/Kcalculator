import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AnswerError, readAnalysis, readChoice, readLabel } from './answers.ts';
import { ANALYSIS, CHOICE, LABEL } from './contract.ts';

const line = {
  ...{ ligne: 0, nom: 'riz blanc', termes: ['riz'], alternatives: [], marque: '', etat: 'cuit' },
  ...{ quantite: 150, unite: 'g', grammes: 150, origine: 'vue' },
};
const analysis = { statut: 'ok', message: '', nom_entree: 'Riz', lignes: [line] };
const choice = { choix: [{ ligne: 1, candidat: 0 }] };
const label = {
  ...{ statut: 'ok', nom: 'Skyr', marque: '', base: '100g', kcal: 57, kj: 242 },
  ...{ proteines: 10, glucides: 4, lipides: 0.2, sucres: 4, fibres: null, sel: 0.1 },
};
const without = (object: object, key: string) => Object.fromEntries(Object.entries(object).filter(([name]) => name !== key));

test('I3 une réponse conforme se lit telle quelle', () => {
  assert.deepEqual(readAnalysis(analysis), analysis);
  assert.deepEqual(readChoice(choice), choice);
  assert.deepEqual(readLabel(label), label);
});

test('I3 une clé de trop est refusée, calories comprises, à chaque étage', () => {
  assert.throws(() => readAnalysis({ ...analysis, kcal: 200 }), AnswerError);
  assert.throws(() => readAnalysis({ ...analysis, lignes: [{ ...line, calories: 200 }] }), AnswerError);
  assert.throws(() => readChoice({ choix: [{ ligne: 1, candidat: 0, kcal: 1 }] }), AnswerError);
  assert.throws(() => readLabel({ ...label, portion: 30 }), AnswerError);
});

test('I3 chaque clé du schéma est obligatoire', () => {
  for (const key of ANALYSIS.schema.required) assert.throws(() => readAnalysis(without(analysis, key)), AnswerError, key);
  for (const key of ANALYSIS.schema.properties.lignes.items.required)
    assert.throws(() => readAnalysis({ ...analysis, lignes: [without(line, key)] }), AnswerError, key);
  for (const key of CHOICE.schema.properties.choix.items.required)
    assert.throws(() => readChoice({ choix: [without(choice.choix[0]!, key)] }), AnswerError, key);
  for (const key of LABEL.schema.required) assert.throws(() => readLabel(without(label, key)), AnswerError, key);
});

test('I3 chaque valeur des énumérations du schéma passe, en capitales aussi ; une autre est refusée', () => {
  for (const key of ['etat', 'unite', 'origine'] as const) {
    for (const value of ANALYSIS.schema.properties.lignes.items.properties[key].enum)
      assert.equal(readAnalysis({ ...analysis, lignes: [{ ...line, [key]: value.toUpperCase() }] }).lignes[0]![key], value);
    assert.throws(() => readAnalysis({ ...analysis, lignes: [{ ...line, [key]: 'autre' }] }), AnswerError);
  }
  for (const statut of ANALYSIS.schema.properties.statut.enum)
    assert.equal(readAnalysis({ ...analysis, statut: statut.toUpperCase() }).statut, statut);
  for (const statut of LABEL.schema.properties.statut.enum) assert.equal(readLabel({ ...label, statut: statut.toUpperCase() }).statut, statut);
  for (const base of LABEL.schema.properties.base.enum) assert.equal(readLabel({ ...label, base: base.toUpperCase() }).base, base);
});

test('I3 un poids négatif, un nombre écrit en texte ou un numéro à virgule sont refusés', () => {
  for (const wrong of [{ grammes: -1 }, { quantite: '2' }, { ligne: 1.5 }])
    assert.throws(() => readAnalysis({ ...analysis, lignes: [{ ...line, ...wrong }] }), AnswerError);
});

test('I12 « ok » sans aucune ligne est refusé : l’entrée resterait en attente ; un autre statut n’en a pas', () => {
  assert.throws(() => readAnalysis({ ...analysis, lignes: [] }), AnswerError);
  const nothing = { statut: 'aucun_aliment', message: 'Une chaise.', nom_entree: '', lignes: [] };
  assert.deepEqual(readAnalysis(nothing), nothing);
});

test('I3 ce qui n’est pas un objet est refusé, et l’erreur ne cite pas la réponse', () => {
  for (const wrong of [null, undefined, 'texte', []]) assert.throws(() => readAnalysis(wrong), AnswerError);
  assert.throws(() => readAnalysis({ ...analysis, statut: 'secret' }), (error: Error) => !error.message.includes('secret'));
});

test('règle 1 ni les alternatives, ni les termes, ni le message ne citent de calories', () => {
  const read = readAnalysis({
    ...{ ...analysis, message: 'Assiette bien garnie, environ 650 kcal.' },
    lignes: [{ ...line, termes: ['riz 130 kcal', 'riz blanc'], alternatives: ['Riz complet (120 kcal)', '200 kcal', 'Riz basmati'] }],
  });
  assert.equal(read.message, '');
  assert.deepEqual(read.lignes[0]!.termes, ['riz', 'riz blanc']);
  assert.deepEqual(read.lignes[0]!.alternatives, ['Riz complet', 'Riz basmati']);
});

test('règle 1 des calories écrites dans un nom ne passent pas : l’entrée perd son nom, la ligne sa mention', () => {
  const entry = (nom_entree: string) => readAnalysis({ ...analysis, nom_entree }).nom_entree;
  for (const name of ['Bol de riz, 900 kcal', 'Bol (1 200 calories)', 'Calories : 900', 'Riz 300kJ', '1 kilocalorie']) assert.equal(entry(name), '', name);
  for (const name of ['Bol de riz', 'Soda sans calories', '2 œufs']) assert.equal(entry(name), name);
  const food = (nom: string) => readAnalysis({ ...analysis, lignes: [{ ...line, nom }] }).lignes[0]!.nom;
  assert.deepEqual([food('riz blanc, 233 kcal'), food('riz (155 kcal)'), food('lait 1,5 %')], ['riz blanc', 'riz', 'lait 1,5 %']);
});
