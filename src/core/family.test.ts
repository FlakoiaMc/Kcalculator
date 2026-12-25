import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILIES, FAMILY_LABELS, familyOfCiqual, familyOfProduct, type Family } from './family.ts';

/** Sous-groupe, sous-sous-groupe et nom, tels que les écrit la table 2025 de l'Anses. */
type Case = readonly [subgroup: string, precise: string, name: string, family: Family];

const agree = (cases: readonly Case[]) =>
  assert.deepEqual(
    cases.map(([subgroup, precise, name]) => [name, familyOfCiqual(subgroup, precise, name)]),
    cases.map(([, , name, family]) => [name, family]),
  );

test('S17 le sous-groupe de Ciqual donne la famille', () => {
  agree([
    ['0104', '000000', 'Pizza au fromage ou pizza margherita, préemballée', 'dish'],
    ['0201', '020101', 'Carotte, crue', 'vegetable'],
    ['0202', '000000', "Pomme de terre, bouillie/cuite à l'eau", 'potato'],
    ['0203', '020301', "Lentille verte, bouillie/cuite à l'eau", 'legume'],
    ['0204', '020401', 'Pomme, chair et peau, crue', 'fruit'],
    ['0205', '000000', 'Noisette, sans sel ajouté', 'nut'],
    ['0301', '030101', 'Riz blanc, cuit, sans sel ajouté', 'refined_grain'],
    ['0405', '000000', 'Thon, rôti/cuit au four', 'fish'],
    ['0410', '041002', 'Oeuf cru', 'egg'],
    ['0501', '050101', 'Lait demi-écrémé, UHT', 'dairy'],
    ['0503', '050303', 'Comté', 'cheese'],
    ['0504', '000000', 'Crème 30% MG, épaisse, rayon frais', 'other_fat'],
    ['0603', '060301', 'Vin rouge', 'alcohol'],
    ['0702', '000000', 'Chocolat noir 70 % de cacao environ, de dégustation, tablette', 'sweet'],
    ['1001', '100101', 'Ketchup, préemballé', 'other'],
  ]);
});

test('S17 le sous-sous-groupe précise le sous-groupe', () => {
  agree([
    ['0401', '040101', 'Boeuf, faux-filet rôti/cuit au four', 'red_meat'],
    ['0401', '040103', 'Poulet, filet sans peau grillé/poêlé', 'poultry'],
    ['0403', '040301', 'Jambon de dinde ou blanc de dinde en tranche', 'cold_cuts'],
    ['0403', '040307', 'Quenelle nature, à cuire', 'dish'],
    ['0403', '040309', 'Saucisse végétale au blé ou seitan, préemballé', 'plant_protein'],
    ['0502', '050203', 'Crème caramel, rayon frais', 'sweet'],
    ['0502', '050205', 'Dessert au soja, rayon frais (aliment moyen)', 'plant_protein'],
    ['0602', '060201', "Jus d'orange, pur jus", 'juice'],
    ['0602', '060203', 'Cola, sucré', 'soft_drink'],
    ['0602', '060206', 'Thé infusé, sans sucres ajoutés', 'drink'],
  ]);
});

test('S17 le nom sépare ce que Ciqual ne sépare pas', () => {
  agree([
    ['0301', '030101', "Quinoa, bouilli/cuit à l'eau, sans sel ajouté", 'whole_grain'],
    ['0302', '030201', 'Pain complet ou intégral (à la farine T150)', 'whole_grain'],
    ['0707', '000000', "Flocons d'avoine", 'whole_grain'],
    ['0401', '040107', 'Canard, magret grillé/poêlé', 'poultry'],
    ['0902', '000000', "Huile d'olive vierge extra", 'olive_oil'],
    ['0902', '000000', "Huile combinée, mélange d'huile d'olive et de graines", 'other_fat'],
  ]);
});

test('S17 le nom corrige un aliment courant que Ciqual range ailleurs', () => {
  agree([
    ['0103', '010304', 'Poisson blanc, cuit (aliment moyen)', 'fish'],
    ['0103', '010304', 'Poisson blanc en sauce, préemballé (aliment moyen)', 'dish'],
    ['0103', '010309', 'Haché végétal à base de soja, préemballé', 'plant_protein'],
    ['0301', '030101', 'Blé dur (grains entiers), précuit, cuit, sans sel ajouté', 'whole_grain'],
    ['0301', '030101', 'Mil, cuit, sans sel ajouté', 'whole_grain'],
    ['0709', '000000', 'Galette de sarrasin, nature, souple (à garnir) préemballée', 'whole_grain'],
    ['0709', '000000', 'Galette des rois feuilletée, fourrée à la pomme', 'sweet'],
    ['0401', '000000', 'Viande blanche, cuite (aliment moyen)', 'poultry'],
    ['0404', '000000', 'Saucisse de volaille type knack (contenant du soja), préemballée', 'cold_cuts'],
    ['0404', '000000', 'Haché à base de boeuf et soja, préemballé', 'red_meat'],
    ['0602', '060207', 'Café, poudre soluble', 'drink'],
    ['0602', '060207', 'Sirop à diluer, sucré', 'soft_drink'],
    ['0603', '060302', 'Bière sans alcool (<1,2° alcool) et sans sucres ajoutés, aromatisée ou non', 'soft_drink'],
    ['1003', '000000', 'Lait de coco', 'other_fat'],
    // Un citron assaisonne : il ne fait pas une portion de fruit.
    ['0204', '020401', 'Citron vert ou lime, chair sans peau, sans pépins, cru', 'other'],
    ['0602', '060201', 'Jus de citron, pur jus', 'other'],
    ['0204', '020401', 'Orange, chair sans peau, sans pépins, crue', 'fruit'],
    ['0204', '020401', 'Kumquat, chair et peau, sans pépin, cru', 'fruit'],
    ['1010', '000000', 'Guacamole, préemballé', 'vegetable'],
    ['1010', '000000', 'Tzatziki à base de yaourt, préemballé', 'dairy'],
    ['1010', '000000', 'Houmous, préemballé', 'plant_protein'],
    ['0000', '000000', "Glace à l'eau ou sorbet ou crème glacée, tout parfum (aliment moyen)", 'sweet'],
    ['1103', '000000', 'Dessert infantile lacté, sucré, nature ou aux fruits', 'other'],
  ]);
});

test('S17 un produit prend la famille de son groupe le plus précis', () => {
  const of = (...tags: string[]) => familyOfProduct(tags, '');
  assert.equal(of('en:fish-meat-eggs', 'en:fish-and-seafood', 'en:fatty-fish'), 'fish');
  assert.equal(of('en:cereals-and-potatoes', 'en:bread', 'en:whole-grain-bread'), 'whole_grain');
  assert.equal(of('en:composite-foods', 'en:one-dish-meals'), 'dish');
  assert.equal(of('en:beverages', 'en:sweetened-beverages'), 'soft_drink');
  assert.equal(familyOfProduct(['en:fats-and-sauces', 'en:fats'], "Huile d'olive vierge extra"), 'olive_oil');
  assert.equal(familyOfProduct(['en:fats-and-sauces', 'en:fats'], 'Beurre doux'), 'other_fat');
});

test('S17 un produit dont aucun groupe n’est connu n’a pas de famille', () => {
  assert.equal(familyOfProduct(['en:fats-and-sauces', 'en:dressings-and-sauces'], "Sauce à l'huile d'olive"), null);
  assert.equal(familyOfProduct(['constructor'], ''), null);
  assert.equal(familyOfProduct([], ''), null);
  assert.equal(familyOfProduct(null, ''), null);
});

test('S17 chaque famille a son nom, à choisir pour un aliment créé à la main', () => {
  assert.deepEqual(Object.keys(FAMILY_LABELS), [...FAMILIES]);
  assert.equal(new Set(Object.values(FAMILY_LABELS)).size, FAMILIES.length);
  assert.deepEqual([FAMILY_LABELS.legume, FAMILY_LABELS.olive_oil, FAMILY_LABELS.egg], ['Légume sec', "Huile d'olive", 'Œuf']);
});
