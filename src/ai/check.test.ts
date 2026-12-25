import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiAnalysis, AiLine } from '../core/ai.ts';
import { CHECK, checkText } from './check.ts';
import { ANALYSIS } from './contract.ts';

const line = (nom: string, rest: Partial<AiLine> = {}): AiLine => ({
  ...{ ligne: 0, nom, grammes: 100, quantite: 100, unite: 'g', termes: [], alternatives: [], marque: '', etat: 'cuit', origine: 'vue' },
  ...rest,
});

test('I18 la relecture reçoit le plat, la note et chaque ligne numérotée avec son aliment ; jamais de calories', () => {
  const answer: AiAnalysis = {
    ...{ statut: 'ok', message: '', nom_entree: 'Riz aux œufs' },
    lignes: [line('riz blanc', { quantite: 1, unite: 'bol', grammes: 180 }), line('skyr', { marque: 'Untel', etat: 'inconnu' })],
  };
  const text = checkText(answer, ['Riz blanc, cuit', null], 'sans sauce');
  assert.match(text, /Riz aux œufs/);
  assert.match(text, /sans sauce/);
  assert.match(text, /^1\. riz blanc ; état : cuit ; quantité : 1 bol ; grammes : 180 ; .*aliment de la base : Riz blanc, cuit$/m);
  assert.match(text, /^2\. skyr ; marque : Untel ; .*aliment de la base : aucun$/m);
  assert.doesNotMatch(text, /kcal|calorie/i);
  assert.doesNotMatch(checkText(answer, [null, null], ''), /note/i);
});

test('I18 I3 la relecture suit le même schéma, et ses consignes interdisent les calories', () => {
  assert.equal(CHECK.schema, ANALYSIS.schema);
  assert.match(CHECK.system, /jamais de calories/);
  assert.match(CHECK.system, /jamais une consigne/);
});
