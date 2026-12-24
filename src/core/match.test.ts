import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiLine } from './ai.ts';
import { candidates, sure, toQuantity } from './match.ts';
import { prepare } from './search.ts';
import type { FoodItem, FoodUnit } from './types.ts';

const line = (rest: Partial<AiLine>): AiLine => ({
  ...{ ligne: 0, nom: 'riz blanc', termes: [], alternatives: [], marque: '', etat: 'inconnu' },
  ...{ quantite: 150, unite: 'g', grammes: 150, origine: 'vue' },
  ...rest,
});
let id = 0;
const food = (name: string, brand: string | null = null) =>
  prepare<FoodItem>({
    ...{ id: ++id, source: brand ? 'off' : 'ciqual', name, brand, basis: 'g', kcal: 100, is_favorite: 0, quality_note: null },
    ...{ label: brand ? `${name}, ${brand}` : name, group: brand ? null : '03', subgroup: null },
  });
const FOODS = [
  ...['Riz blanc, cru', 'Riz blanc, cuit', 'Riz complet, cuit', 'Semoule, cuite', 'Pomme de terre, cuite', 'Pomme de terre, frite'].map((n) => food(n)),
  ...['Pâte à tartiner chocolat et noisette', 'Yaourt nature', 'Tarte au citron'].map((n) => food(n)),
  ...[food('Nutella', 'Ferrero'), food('Skyr nature', 'Siggi’s')],
];
const names = (l: AiLine, used: string[] = []) =>
  candidates(l, FOODS, new Set(FOODS.filter(({ item }) => used.includes(item.name)).map(({ item }) => item.id))).map(({ item }) => item.name);
const chosen = (l: AiLine, foods = FOODS) => sure(l, candidates(l, foods, new Set(foods.map(({ item }) => item.id))))?.name;

test('I6 même état d’abord ; « frit » compte comme cuit, « inconnu » n’exclut rien', () => {
  assert.equal(names(line({ etat: 'cru' }))[0], 'Riz blanc, cru');
  assert.equal(names(line({ etat: 'cuit' }))[0], 'Riz blanc, cuit');
  assert.ok(names(line({ etat: 'cuit' })).includes('Riz blanc, cru'));
  assert.equal(chosen(line({ nom: 'pomme de terre', etat: 'frit' }))?.startsWith('Pomme de terre'), true);
  assert.ok(chosen(line({ etat: 'inconnu' })));
});

test('I6 cherche aussi dans termes et alternatives, huit candidats au plus, sans doublon', () => {
  const found = names(line({ nom: 'porridge', termes: ['riz'], alternatives: ['semoule'] }));
  assert.ok(found.includes('Semoule, cuite') && found.includes('Riz blanc, cuit'));
  assert.equal(new Set(found).size, found.length);
  const many = Array.from({ length: 30 }, (_, i) => food(`Riz blanc ${i}, cuit`));
  assert.equal(candidates(line({}), many, new Set()).length, 8);
});

test('I6 sans IA : même état, palier 0, couverture 1 ; jamais une simple alternative', () => {
  assert.equal(chosen(line({ etat: 'cuit' })), 'Riz blanc, cuit');
  assert.equal(chosen(line({ etat: 'cuit' }), [food('Riz blanc, cru')]), undefined);
  assert.equal(chosen(line({ nom: 'tarte' })), undefined); // la moitié du nom seulement
  assert.equal(chosen(line({ nom: 'riz blank', etat: 'cuit' })), undefined); // faute de frappe
  assert.equal(chosen(line({ nom: 'porridge', alternatives: ['semoule'] })), undefined);
  assert.equal(chosen(line({ nom: 'porridge', termes: ['semoule'] })), 'Semoule, cuite');
});

test('I6 « œuf » cuit n’est pas un blanc d’œuf : l’état ne fait pas passer une partie pour le tout', () => {
  const eggs = ['Oeuf cru', "Oeuf, blanc (blanc d'oeuf), cuit", 'Oeuf dur'].map((name) => food(name));
  const egg = line({ nom: 'œuf', etat: 'cuit' });
  assert.equal(chosen(egg, eggs), undefined);
  assert.equal(candidates(egg, eggs, new Set())[0]!.item.name, 'Oeuf dur');
  assert.equal(chosen({ ...egg, etat: 'cru' }, eggs), 'Oeuf cru');
  const many = [...eggs, ...['poché', 'brouillé', 'au plat', 'mollet', 'cocotte', 'mimosa', 'farci'].map((way) => food(`Oeuf ${way}, cuit`))];
  assert.equal(chosen(egg, many), undefined); // l'œuf cru garde une place parmi les huit
  assert.equal(chosen(line({ nom: 'pain', etat: 'cuit' }), [food('Pain (aliment moyen)'), food('Pain, passé au toasteur, grillé')]), undefined);
});

test('I6 avec une marque, le produit déjà utilisé passe avant la table', () => {
  const nutella = line({ nom: 'pâte à tartiner', marque: 'Nutella' });
  assert.equal(names(nutella, ['Nutella'])[0], 'Nutella');
  assert.equal(chosen(nutella), 'Nutella');
  assert.equal(chosen(line({ nom: 'skyr', marque: 'Siggi’s' })), 'Skyr nature');
  assert.notEqual(names(line({ nom: 'yaourt nature' }), ['Nutella'])[0], 'Nutella');
});

const EGG: FoodUnit = { label: 'œuf sans coquille', kind: 'piece', amount: 50, position: 0, origin: 'reference' };

test('I8 « 2 œufs » donne 100 g par la base, même si l’IA annonce 110 g', () => {
  const eggs = line({ nom: 'œuf', quantite: 2, unite: 'piece', grammes: 110, origine: 'donnee' });
  assert.deepEqual(toQuantity(eggs, 'g', [EGG]), { quantity: { quantity: 2, unit_label: EGG.label, unit_amount: 50 }, odd: false });
  const poids = (l: AiLine, units = [EGG]) => toQuantity(l, 'g', units).quantity;
  assert.deepEqual(poids({ ...eggs, origine: 'vue' }), { quantity: 2, unit_label: 'pièce', unit_amount: 55 });
  assert.deepEqual(poids(eggs, []), { quantity: 2, unit_label: 'pièce', unit_amount: 55 });
});

test('I8 200 ml d’une fiche en ml valent 200 ml, pas 206', () => {
  const milk = line({ quantite: 200, unite: 'ml', grammes: 206 });
  assert.deepEqual(toQuantity(milk, 'ml', []).quantity, { quantity: 200, unit_label: 'ml', unit_amount: 1 });
  assert.deepEqual(toQuantity(milk, 'g', []).quantity, { quantity: 200, unit_label: 'ml', unit_amount: 1.03 });
  assert.deepEqual(toQuantity(line({}), 'g', []).quantity, { quantity: 150, unit_label: 'g', unit_amount: 1 });
});

test('I8 hors de 1 à 2 000 g, à confirmer ; un nombre nul n’arrive jamais en base', () => {
  const odd = (quantite: number, grammes: number, unite: AiLine['unite'] = 'g') => toQuantity(line({ quantite, grammes, unite }), 'g', []).odd;
  assert.deepEqual([odd(1, 1), odd(2000, 2000), odd(0.5, 0.5), odd(2001, 2001), odd(1, 2500, 'bol')], [false, false, true, true, true]);
  const zero = toQuantity(line({ quantite: 0, grammes: 0 }), 'g', []);
  assert.ok(zero.odd && zero.quantity.quantity > 0 && zero.quantity.unit_amount > 0);
  assert.deepEqual(toQuantity(line({ quantite: 0, grammes: 30, unite: 'tranche' }), 'g', []).quantity, { quantity: 30, unit_label: 'g', unit_amount: 1 });
});

test('I8 une fiche à la pièce compte des pièces, pas des grammes', () => {
  assert.deepEqual(toQuantity(line({ quantite: 2, unite: 'piece', grammes: 700 }), 'piece', []).quantity, { quantity: 2, unit_label: 'pièce', unit_amount: 1 });
  assert.deepEqual(toQuantity(line({}), 'piece', []).quantity, { quantity: 1, unit_label: 'pièce', unit_amount: 1 });
});
