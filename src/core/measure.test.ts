import assert from 'node:assert/strict';
import { test } from 'node:test';
import { baseUnit, changeUnit, countText, counterOf, fmtQuantity, PORTIONS, quantityToAdd, spokenLine, unitChoices } from './measure.ts';
import type { FoodUnit, Quantity, Unit } from './types.ts';

const G = baseUnit('g');
const ML = baseUnit('ml');
const PIECE = baseUnit('piece');
const EGG = { label: 'œuf sans coquille', amount: 50 };

const unit = (label: string, amount: number, position: number): FoodUnit => ({
  label,
  amount,
  position,
  kind: 'autre',
  origin: 'reference',
});
const q = (quantity: number, { label, amount } = G): Quantity => ({ quantity, unit_label: label, unit_amount: amount });
/** Les espaces insécables, vérifiées une fois, se lisent ensuite comme des espaces. */
const plain = (text: string) => text.replaceAll(/[\u00a0\u202f]/g, ' ');

test('A13 une fiche se compte en g, en ml ou en pièces, une unité valant 1', () => {
  assert.deepEqual(G, { label: 'g', amount: 1 });
  assert.deepEqual(ML, { label: 'ml', amount: 1 });
  assert.deepEqual(PIECE, { label: 'pièce', amount: 1 });
});

test('J12 les mesures suivent l’unité de base, dans leur ordre', () => {
  const units = [unit('c. à café d’huile', 5, 1), unit('c. à soupe d’huile', 14, 0)];
  assert.deepEqual(unitChoices('g', units), [
    G,
    { label: 'c. à soupe d’huile', amount: 14 },
    { label: 'c. à café d’huile', amount: 5 },
  ]);
  assert.deepEqual(unitChoices('ml', []), [ML]);
});

test('J12 la mesure en cours reste proposée, même disparue de la fiche', () => {
  assert.deepEqual(unitChoices('g', [], EGG), [G, EGG]);
  assert.deepEqual(unitChoices('g', [unit(EGG.label, 50, 0)], EGG), [G, EGG]);
  assert.deepEqual(unitChoices('g', [], G), [G]);
});

test('J12 la mesure en cours garde son poids si la fiche en a changé, sans doubler le nom', () => {
  assert.deepEqual(unitChoices('g', [unit(EGG.label, 55, 0), unit('gros œuf', 65, 1)], EGG), [
    G,
    EGG,
    { label: 'gros œuf', amount: 65 },
  ]);
});

test('A11 le + ajoute la dernière quantité notée, sinon la première mesure, sinon 100 g, 100 ml ou 1 pièce', () => {
  const units = [unit('gros œuf', 65, 1), unit(EGG.label, 50, 0)];
  assert.deepEqual(quantityToAdd('g', units, q(150)), q(150));
  assert.deepEqual(quantityToAdd('g', units), q(1, EGG));
  assert.deepEqual(quantityToAdd('g', []), q(100));
  assert.deepEqual(quantityToAdd('ml', []), q(100, ML));
  assert.deepEqual(quantityToAdd('piece', []), q(1, PIECE));
});

test('A11 le contenu entier d’un paquet ne se propose pas : la part, sinon 100 g', () => {
  const fromPackage = (label: string, amount: number, position: number) => ({ ...unit(label, amount, position), origin: 'package' as const });
  const pack = fromPackage('paquet (400 g)', 400, 1);
  assert.deepEqual(quantityToAdd('g', [pack]), q(100));
  assert.deepEqual(quantityToAdd('g', [pack, fromPackage('part (15 g)', 15, 0)]), q(1, { label: 'part (15 g)', amount: 15 }));
});

test('J12 au plus 5 000 g ou ml, ou 100 mesures ; au moins un centième : la base refuse zéro', () => {
  assert.deepEqual([G, ML, EGG, PIECE].map((unit) => counterOf(unit).max), [5000, 5000, 100, 100]);
  assert.deepEqual([G, ML, EGG, PIECE].map((unit) => counterOf(unit).min), [0.01, 0.01, 0.01, 0.01]);
});

const step = (x: number, unit: Unit, direction: 1 | -1) => counterOf(unit).step(x, direction);

test('J12 à 20 g et en dessous, un gramme à la fois ; − s’arrête au dernier pas', () => {
  assert.deepEqual([step(9, G, 1), step(9, G, -1), step(19, ML, 1), step(20, G, -1)], [10, 8, 20, 19]);
  assert.deepEqual([step(20, G, 1), step(21, G, -1), step(30, G, -1)], [30, 11, 20]);
  assert.deepEqual([step(1, G, -1), step(0.5, G, -1)], [null, null]); // pour retirer, on balaie (J35)
});

test('J12 les boutons avancent de 10 g ou ml, ou d’une demi-mesure', () => {
  assert.equal(step(150, G, 1), 160);
  assert.equal(step(150, G, -1), 140);
  assert.equal(step(2, EGG, 1), 2.5);
  assert.equal(step(1, PIECE, -1), 0.5);
  assert.equal(step(4990, ML, 1), 5000);
});

test('J12 un bouton qui mènerait à zéro ou au-delà du maximum est grisé', () => {
  assert.equal(step(1, G, -1), null);
  assert.equal(step(0.5, EGG, -1), null);
  assert.equal(step(1.0000000000000002, G, -1), null); // poids né d'une conversion
  assert.equal(step(5000, G, 1), null);
  assert.equal(step(4995, G, 1), null);
  assert.equal(step(100, EGG, 1), null);
});

test('J12 une quantité au-delà du maximum, née d’un changement de mesure, peut encore descendre', () => {
  const pat = { label: 'noisette de beurre', amount: 5 };
  const butter = changeUnit(q(600), pat);
  assert.equal(butter.quantity, 120);
  assert.equal(step(butter.quantity, pat, -1), 119.5);
  assert.equal(step(butter.quantity, pat, 1), null);
});

test('J3 le compteur de portions avance par 0,5 et va de 0,05 à 50', () => {
  const { min, max, step } = PORTIONS;
  assert.deepEqual([min, max], [0.05, 50]);
  assert.equal(step(1, 1), 1.5);
  assert.equal(step(1, -1), 0.5);
  assert.equal(step(0.5, -1), null);
  assert.equal(step(49.5, 1), 50);
  assert.equal(step(50, 1), null);
});

test('J12 changer de mesure garde le poids', () => {
  assert.deepEqual(changeUnit(q(100), EGG), q(2, EGG));
  assert.deepEqual(changeUnit(q(2, EGG), G), q(100));
  assert.deepEqual(changeUnit(q(3, EGG), { label: 'gros œuf', amount: 60 }), q(2.5, { label: 'gros œuf', amount: 60 }));
});

test('J13 l’unité de base d’un autre aliment garde le poids ; A13 1 ml vaut 1 g', () => {
  assert.deepEqual(changeUnit(q(2, EGG), ML), q(100, ML));
});

test('J2 une quantité : « 150 g », « 2 × œuf sans coquille · 100 g », « 1 pièce »', () => {
  assert.equal(plain(fmtQuantity(q(150), 'g')), '150 g');
  assert.equal(plain(fmtQuantity(q(1200, ML), 'ml')), '1 200 ml');
  assert.equal(plain(fmtQuantity(q(2, EGG), 'g')), '2 × œuf sans coquille · 100 g');
  assert.equal(plain(fmtQuantity(q(1.5, { label: 'verre', amount: 200 }), 'ml')), '1,5 × verre · 300 ml');
  assert.equal(plain(fmtQuantity(q(1, PIECE), 'piece')), '1 pièce');
  assert.equal(plain(fmtQuantity(q(1.5, PIECE), 'piece')), '1,5 pièce');
  assert.equal(plain(fmtQuantity(q(2, PIECE), 'piece')), '2 pièces');
  assert.equal(plain(fmtQuantity(q(12.25, PIECE), 'piece')), '12,25 pièces');
  assert.equal(plain(fmtQuantity(q(2, { label: 'boîte', amount: 6 }), 'piece')), '2 × boîte · 12 pièces');
});

test('J2 une mesure appelée « pièce » n’est pas l’unité de base d’une fiche en grammes', () => {
  assert.equal(plain(fmtQuantity(q(2, { label: 'pièce', amount: 35 }), 'g')), '2 × pièce · 70 g');
});

test('I8 des ml comptés sur une fiche en grammes gardent leur poids', () => {
  const soup = q(200, { label: 'ml', amount: 1.03 });
  assert.equal(plain(fmtQuantity(soup, 'g')), '200 ml · 206 g');
  assert.equal(spokenLine('Soupe', soup, 'g', 80), 'Soupe, 200 millilitres, 206 grammes, 80 kilocalories');
});

test('partie 16 un nombre reste collé à son unité', () => {
  assert.equal(fmtQuantity(q(150), 'g'), '150\u00a0g');
  assert.equal(fmtQuantity(q(2, EGG), 'g'), '2\u00a0×\u00a0œuf sans coquille · 100\u00a0g');
});

test('J2 un poids s’écrit à l’unité dès 100 g ; en dessous, une décimale tapée se voit', () => {
  assert.equal(plain(fmtQuantity(q(129.0323), 'g')), '129 g'); // J20
  assert.equal(plain(fmtQuantity(q(12.5), 'g')), '12,5 g'); // partie 16
  assert.equal(plain(fmtQuantity(q(2.25), 'g')), '2,25 g');
  assert.equal(plain(fmtQuantity(q(151.69), 'g')), '152 g');
  assert.equal(plain(fmtQuantity(q(99.96), 'g')), '100 g');
  assert.equal(plain(fmtQuantity(q(1 / 3, EGG), 'g')), '0,33 × œuf sans coquille · 16,7 g');
});

test('J2 une mesure bien trop grande ne s’écrit pas « 0 × » : le poids suffit', () => {
  const sugar = changeUnit(q(4), { label: 'paquet (1 kg)', amount: 1000 });
  assert.equal(plain(fmtQuantity(sugar, 'g')), '4 g');
  assert.equal(plain(fmtQuantity({ ...sugar, quantity: 0.005 }, 'g')), '0,01 paquet, 5 g');
});

test('partie 16 la ligne lue par VoiceOver : « Riz blanc, 150 grammes, 233 kilocalories »', () => {
  assert.equal(spokenLine('Riz blanc', q(150), 'g', 232.5), 'Riz blanc, 150 grammes, 233 kilocalories');
  assert.equal(spokenLine('Lait', q(200, ML), 'ml', 95), 'Lait, 200 millilitres, 95 kilocalories');
  assert.equal(spokenLine('Pizza', q(1, PIECE), 'piece', 900), 'Pizza, 1 pièce, 900 kilocalories');
});

test('partie 16 VoiceOver accorde : le pluriel commence à deux', () => {
  assert.equal(spokenLine('Sel', q(1), 'g', 0), 'Sel, 1 gramme, 0 kilocalorie');
  assert.equal(spokenLine('Sel', q(0.5), 'g', 1.4), 'Sel, 0,5 gramme, 1 kilocalorie');
  assert.equal(spokenLine('Sucre', q(2), 'g', 1.6), 'Sucre, 2 grammes, 2 kilocalories');
  assert.equal(spokenLine('Sucre', q(1.996), 'g', 8), 'Sucre, 2 grammes, 8 kilocalories'); // lu comme affiché
});

test('partie 16 VoiceOver lit la mesure et son poids', () => {
  assert.equal(
    spokenLine('Oeuf cru', q(2, EGG), 'g', 140),
    'Oeuf cru, 2 fois œuf sans coquille, 100 grammes, 140 kilocalories',
  );
  assert.equal(
    spokenLine('Oeuf cru', q(1, EGG), 'g', 70),
    'Oeuf cru, 1 fois œuf sans coquille, 50 grammes, 70 kilocalories',
  );
});

test('J19 VoiceOver dit qu’une valeur manque', () => {
  assert.equal(
    spokenLine('Produit 3000000000001', q(100), 'g', null),
    'Produit 3000000000001, 100 grammes, calories inconnues',
  );
});

test('P4 une portion d’emballage se compte comme une part de recette : « 1 part, 15 g »', () => {
  const part = { label: 'part (15 g)', amount: 15 };
  assert.equal(fmtQuantity(q(1, part), 'g'), '1\u00a0part, 15\u00a0g');
  assert.equal(fmtQuantity(q(2, part), 'g'), '2\u00a0parts, 30\u00a0g');
  assert.equal(fmtQuantity(q(1, { label: 'part (15 g)', amount: 20 }), 'g'), '1\u00a0part, 20\u00a0g', 'corrigée depuis');
  assert.equal(countText(q(0.5, { label: 'paquet (500 g)', amount: 500 })), '0,5\u00a0paquet');
  assert.equal(countText(q(2, EGG)), '2\u00a0×\u00a0œuf sans coquille');
  assert.equal(spokenLine('Moussaka', q(1, part), 'g', 384), 'Moussaka, 1 part, 15 grammes, 384 kilocalories');
});
