import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fold, prepare, search, stateOf } from './search.ts';
import type { Searchable } from './types.ts';

interface Reference {
  aliments: { libelle: string; groupe: string; sous_groupe: string | null }[];
  cas: { requete: string; attendu: string[] }[];
}
const reference: Reference = JSON.parse(
  readFileSync(new URL('../../doc/specs/reference/base/cas_recherche.json', import.meta.url), 'utf8'),
);
const index = reference.aliments.map((a) => prepare({ label: a.libelle, group: a.groupe, subgroup: a.sous_groupe }));

const labels = (query: string, foods: readonly Searchable[]) =>
  search(query, foods.map(prepare)).map((hit) => hit.item.label);
const food = (label: string, group: string | null = null): Searchable => ({ label, group, subgroup: null });

for (const { requete, attendu } of reference.cas) {
  test(`A8 cas de référence « ${requete} »`, () => {
    assert.deepEqual(
      search(requete, index, 3).map((hit) => hit.item.label),
      attendu,
    );
  });
}

test('A8 la clé garde la forme de l’original : I6 y lit le palier (0) et la couverture (−1)', () => {
  const rice = prepare({ label: 'Riz blanc, cuit, sans sel ajouté', group: '03', subgroup: null });
  assert.deepEqual(search('riz', [rice])[0]?.key, [0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 6, 'riz blanc, cuit, sans sel ajoute']);
  assert.equal(search('ri', [rice])[0]?.key[0], 1, 'un début de mot n’est pas un mot entier');
  const pie = prepare({ label: 'Tarte aux pommes', group: '07', subgroup: null });
  assert.equal(search('pomme', [pie])[0]?.key[4], -0.5, 'un mot sur deux de la tête');
});

test('A8 un aliment qui ne contient qu’une partie des mots passe derrière, marqué « proche »', () => {
  const hits = search('blanquette de veau', index, 3);
  assert.deepEqual(hits.map((hit) => hit.close), [false, true, true]);
});

test('A9 vingt résultats au plus, moins si on le demande', () => {
  assert.equal(search('riz', index).length, 20);
  assert.equal(search('riz', index, 5).length, 5);
});

test('A8 une requête sans aucun mot ne rend rien', () => {
  for (const query of ['', '   ', '?!', '’']) assert.deepEqual(search(query, index), [], JSON.stringify(query));
});

test('A8 un produit sans groupe se cherche par son nom et sa marque', () => {
  const foods = [food('Crème dessert vanille, Marque Témoin'), food('Crème de marrons', '07'), food('Témoin lumineux')];
  assert.deepEqual(labels('creme temoin', foods)[0], 'Crème dessert vanille, Marque Témoin');
});

test('A8 à clé égale, l’ordre de l’index est gardé', () => {
  const twins = [food('Riz blanc, cru', '03'), food('riz blanc, cru', '03')];
  assert.deepEqual(labels('riz', twins), ['Riz blanc, cru', 'riz blanc, cru']);
  assert.deepEqual(labels('riz', twins.toReversed()), ['riz blanc, cru', 'Riz blanc, cru']);
});

test('A8 une forme à part recule, sauf si la requête la nomme', () => {
  const beans = [food('Haricots verts, purée', '02'), food('Haricot vert, cuit', '02')];
  assert.equal(labels('haricots verts', beans)[0], 'Haricot vert, cuit');
  assert.equal(labels('purée de haricots verts', beans)[0], 'Haricots verts, purée');
});

test('A8 la version courante d’un aliment passe devant : « nature » en fin de libellé, « tout type »', () => {
  const yogurts = [food('Yaourt ou lait fermenté, aux fruits (aliment moyen)'), food('Yaourt ou lait fermenté, nature')];
  assert.equal(labels('yaourt', yogurts)[0], 'Yaourt ou lait fermenté, nature');
  const mushrooms = [food('Champignon, cèpe, cru', '02'), food('Champignon, tout type, cru', '02')];
  assert.equal(labels('champignons', mushrooms)[0], 'Champignon, tout type, cru');
});

test('A8 « sel » et « eau » sont neutres après la virgule, pas dans le nom', () => {
  assert.equal(labels('céleri', [food('Sel au céleri', '10'), food('Céleri branche, cru', '02')])[0], 'Céleri branche, cru');
  const oats = [food("Flocons d'avoine bouillis/cuits à l'eau", '03'), food("Flocons d'avoine", '07')];
  assert.equal(labels("flocons d'avoine", oats)[0], "Flocons d'avoine");
});

test('A8 un mot du quotidien, ou deux, devient celui de la table', () => {
  const foods = [
    food('Pomme de terre, cuite', '02'), food('Patate douce, crue', '02'),
    food('Lait demi-écrémé, UHT', '05'), food('Boisson au soja, préemballée', '06'),
    food('Cola, sucré', '06'), food('Cola, sans sucres ajoutés, avec édulcorants', '06'),
  ];
  for (const [query, first] of [
    ['patates', 'Pomme de terre, cuite'], ['patates douces', 'Patate douce, crue'],
    ['lait de soja', 'Boisson au soja, préemballée'], ['lait soja', 'Boisson au soja, préemballée'],
    ['coca', 'Cola, sucré'], ['Coca-Cola zéro', 'Cola, sans sucres ajoutés, avec édulcorants'],
  ] as const)
    assert.equal(labels(query, foods)[0], first, query);
});

test('A9 un produit se trouve par son nom, même quand la table dit ce mot autrement', () => {
  const foods = [
    food('Pâte à tartiner chocolat et noisette', '07'), food('Nutella, Marque Témoin'),
    food('Jambon cuit, supérieur', '04'), food('Jambon blanc, Marque Témoin'),
    food('Pâtes sèches, standard, cuites', '03'), food('Spaghetti complets, Marque Témoin'),
  ];
  for (const [query, expected] of Object.entries({
    nutella: ['Nutella, Marque Témoin', 'Pâte à tartiner chocolat et noisette'],
    'jambon blanc': ['Jambon blanc, Marque Témoin', 'Jambon cuit, supérieur'],
    spaghettis: ['Pâtes sèches, standard, cuites', 'Spaghetti complets, Marque Témoin'],
  }))
    assert.deepEqual(labels(query, foods).slice(0, 2).toSorted(), expected, query);
});

test('A8 un mot tapé seul met la forme courante en tête, sans rien retirer', () => {
  const bread = 'Farine de blé tendre ou froment T55 (pour pains)';
  const flours = [food('Farine de riz', '03'), food('Farine du moulin'), food(bread, '03'), food('Farine de maïs', '03')];
  const others = search('farine', flours.map(prepare)).slice(1);
  assert.equal(labels('farine', flours)[0], bread);
  assert.deepEqual(others.map((hit) => hit.item.label), ['Farine du moulin', 'Farine de maïs', 'Farine de riz']);
  assert.ok(others.every((hit) => !hit.close));
  assert.equal(labels('farine de riz', flours)[0], 'Farine de riz');
  assert.deepEqual(labels('farine', [food('Farine du moulin')]), ['Farine du moulin'], 'sans la table');
});

test('A11 l’état se lit dans le libellé : cru l’emporte, une cuisson vaut cuit', () => {
  assert.equal(stateOf('Pomme, chair et peau, crue'), 'cru');
  assert.equal(stateOf('Poulet, filet sans peau grillé/poêlé'), 'cuit');
  assert.equal(stateOf('Pomme de terre, frite, surgelée, crue'), 'cru');
  assert.equal(stateOf('Miel'), null);
  assert.equal(stateOf('Porc, filet mignon cuit'), 'cuit');
  // Le mot y est, mais pas la cuisson.
  assert.equal(stateOf('Fromage de chèvre à pâte pressée non cuite, type tomme'), null);
  assert.equal(stateOf('Pomme de terre sautée/poêlée/rissolée, préfrite, surgelée, à cuire'), null);
  assert.equal(stateOf('Frites de pommes de terre, surgelées, préfrites, pour cuisson au four'), null);
  assert.equal(stateOf('Bonbon dur et sucette'), null);
  assert.equal(stateOf('Crumble'), null);
});

test('A8 fold retire accents, casse et ligatures', () => {
  assert.equal(fold('Épinard à l’Œuf'), "epinard a l'oeuf");
  assert.equal(fold('Pâte\u0301'), 'pate', 'accent tapé à part');
});
