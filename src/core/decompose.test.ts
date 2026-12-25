import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { cpuMs } from '../../scripts/cpu.ts';
import { decompose, readIngredients, type PackIngredient } from './decompose.ts';
import type { Values } from './types.ts';

const cases = new URL('../../doc/specs/v2/reference/decomposer.cas.json', import.meta.url);

interface Listed {
  nom: string;
  ciqual: string | null;
  estime: number;
  ecrit?: number;
  ingredients?: Listed[];
}
interface Pack {
  nom: string;
  etiquette: Values;
  ingredients: Listed[];
  attendu: [code: string, percent: number][] | null;
}
const packs: Pack[] = JSON.parse(readFileSync(cases, 'utf8')).plats;

const listed = ({ nom, ciqual, estime, ecrit, ingredients }: Listed): PackIngredient => ({
  ...{ name: nom, code: ciqual, estimate: estime, written: ecrit ?? null },
  parts: (ingredients ?? []).map(listed),
});

const db = new DatabaseSync('public/ciqual.sqlite', { readOnly: true });
const foods = new Map(db.prepare('SELECT * FROM food').all().map((food) => [food.code as string, food as unknown as Values]));
db.close();
const card = (code: string) => foods.get(code);

/** « 6102 » à 21,3 % : comme decomposer.cas.json les écrit. */
const percents = (shares: ReturnType<typeof decompose>) => shares && shares.map(({ code, share }) => [code, Math.round(share * 1000) / 10]);

test('P13 les plats de decomposer.cas.json, à l’identique', () => {
  assert.equal(packs.length, 4);
  for (const { nom, etiquette, ingredients, attendu } of packs)
    assert.deepEqual(percents(decompose(ingredients.map(listed), etiquette, card)), attendu, nom);
});

test('P13 les parts font 1, de la plus lourde à la plus légère', () => {
  const shares = decompose(packs[0]!.ingredients.map(listed), packs[0]!.etiquette, card)!.map(({ share }) => share);
  assert.ok(Math.abs(shares.reduce((sum, share) => sum + share, 0) - 1) < 1e-9);
  assert.deepEqual(shares, shares.toSorted((a, b) => b - a));
});

test('P13 un plat se décompose sans attente visible : moins de 100 ms', () => {
  for (const { nom, etiquette, ingredients } of packs) {
    const ms = cpuMs(() => decompose(ingredients.map(listed), etiquette, card));
    assert.ok(ms < 100, `${nom} : ${ms.toFixed(1)} ms`);
  }
});

type Known = number | null;
const values = (kcal: Known, protein: Known = 0, carbs: Known = 0, fat: Known = 0): Values => ({
  ...{ kcal, protein, carbs, fat },
  ...{ fiber: null, sugars: null, salt: null },
});
const item = (code: string | null, estimate: number, more: Partial<PackIngredient> = {}): PackIngredient => ({
  ...{ name: code ?? 'arôme', code, estimate, written: null, parts: [] },
  ...more,
});
/** Un riz au poulet, sur des valeurs rondes. */
const CARDS: Record<string, Values> = {
  ...{ riz: values(150, 3, 33, 0), poulet: values(120, 24, 0, 2.5), creme: values(300, 2, 3, 30), mystere: values(null) },
  ...{ mie: values(100, 10, 10, 10), croute: values(100, 10, 10, 10), sel: { ...values(0), salt: 100 } },
};
const rice = [item('riz', 60), item('poulet', 40)];
const label = values(138, 11.4, 19.8, 1);
const made = (ingredients: readonly PackIngredient[], on: Values = label) => decompose(ingredients, on, (code) => CARDS[code]);

test('P13 un plat simple retrouve ses parts', () => {
  assert.deepEqual(percents(made(rice)), [['riz', 60], ['poulet', 40]]);
});

test('P13 refus : pas de calories sur l’étiquette', () => {
  assert.equal(made(rice, { ...label, kcal: null }), null);
});

test('P13 refus : moins de deux aliments connus', () => {
  assert.equal(made([item('riz', 100)], values(150, 3, 33, 0)), null);
  assert.equal(made([]), null);
});

test('P13 refus : moins de 90 % du poids en aliments connus', () => {
  assert.notEqual(made([...rice, item(null, 11)]), null); // 100 sur 111
  assert.equal(made([...rice, item(null, 12)]), null); // 100 sur 112
  assert.equal(made([...rice, item('absent', 12)]), null); // un code hors de la table
  assert.equal(made([...rice, item('mystere', 12)]), null); // une fiche sans calories
});

test('P13 refus : l’étiquette ne se retrouve pas, à 10 % près pour les calories, à 2,5 g près pour chaque macro', () => {
  // Deux aliments aux mêmes valeurs : aucun mélange ne rapproche de l'étiquette.
  const on = (changed: Partial<Values>) => made([item('mie', 60), item('croute', 40)], { ...values(100, 10, 10, 10), ...changed });
  assert.notEqual(on({ kcal: 111 }), null);
  assert.equal(on({ kcal: 112 }), null);
  for (const macro of ['protein', 'carbs', 'fat'] as const) {
    assert.notEqual(on({ [macro]: 12.4 }), null, macro);
    assert.equal(on({ [macro]: 12.6 }), null, macro);
  }
});

test('P13 une macro absente de l’étiquette n’empêche rien', () => {
  assert.notEqual(made(rice, { ...label, protein: null, fat: null }), null);
});

test('P13 un ingrédient composé vaut ses parties, si toutes sont connues', () => {
  const parts = [item('riz', 60), item('poulet', 40)];
  assert.deepEqual(percents(made([item(null, 100, { parts })])), [['riz', 60], ['poulet', 40]]);
  assert.equal(made([item(null, 100, { parts: [...parts, item(null, 1)] })]), null);
  // Connu lui-même, il reste entier.
  assert.deepEqual(percents(made([item('riz', 60, { parts: [item('creme', 60)] }), item('poulet', 40)])), [['riz', 60], ['poulet', 40]]);
});

test('P13 un aliment répété ne fait qu’une ligne ; sous 1 %, il disparaît, sauf le sel', () => {
  const twice = [item('riz', 40), item('poulet', 39.2), item('riz', 20), item('creme', 0.4, { written: 0.4 }), item('sel', 0.4, { written: 0.4 })];
  const shares = made(twice, { ...label, salt: 0.4 })!;
  assert.deepEqual(shares.map(({ code }) => code), ['riz', 'poulet', 'sel']);
  assert.ok(shares[2]!.share < 0.01);
});

test('P13 la liste brute d’Open Food Facts, champs en texte ou en nombre', () => {
  const raw = [
    { id: 'en:aubergine', text: 'Aubergines', ciqual_food_code: '20053', percent: 21, percent_estimate: 20.5, vegan: 'yes' },
    { text: 'riz', ciqual_proxy_food_code: '9100', percent: '27,6', percent_estimate: '27.35' },
    { text: 'épices', percent_estimate: 1, ingredients: [{ text: 'cumin', ciqual_food_code: 11035, percent_estimate: 1 }] },
  ];
  assert.deepEqual(readIngredients(raw), [
    { name: 'Aubergines', code: '20053', estimate: 20.5, written: 21, parts: [] },
    { name: 'riz', code: '9100', estimate: 27.35, written: 27.6, parts: [] },
    { name: 'épices', code: null, estimate: 1, written: null, parts: [{ name: 'cumin', code: '11035', estimate: 1, written: null, parts: [] }] },
  ]);
});

test('P13 un champ abîmé vaut un champ absent, sans perdre les autres', () => {
  const empty = { name: '', code: null, estimate: 0, written: null, parts: [] };
  assert.deepEqual(readIngredients([{ text: 'eau', ciqual_food_code: '18066', percent: 'env. 10', percent_estimate: null, ingredients: 'eau' }]), [
    { ...empty, name: 'eau', code: '18066' },
  ]);
  assert.deepEqual(readIngredients([{ text: 12, ciqual_food_code: {}, percent: -3, percent_estimate: 140, ingredients: {} }]), [empty]);
  assert.deepEqual(readIngredients([{ ciqual_food_code: '', ciqual_proxy_food_code: '9100', percent: NaN }]), [{ ...empty, code: '9100' }]);
  assert.deepEqual(readIngredients([null, 'sel', 3, [], { text: 'sel' }]), [{ ...empty, name: 'sel' }]);
  for (const raw of [undefined, null, 'eau, sel', 5, {}]) assert.deepEqual(readIngredients(raw), []);
});
