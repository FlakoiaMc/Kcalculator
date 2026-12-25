import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { CUTOUTS, cutoutAddress, cutoutOf, dishAddress, packAddress, picturesOf } from './picture.ts';

test('A19 les adresses officielles : emballage, aliment détouré, plat', () => {
  assert.equal(packAddress('3302740044786', 'front_fr.1123'), 'https://images.openfoodfacts.org/images/products/330/274/004/4786/front_fr.1123.200.jpg');
  assert.equal(packAddress('20724696', 'front_en.7'), 'https://images.openfoodfacts.org/images/products/000/002/072/4696/front_en.7.200.jpg');
  assert.equal(cutoutAddress('minced beef'), 'https://www.themealdb.com/images/ingredients/minced_beef-small.png');
  assert.equal(dishAddress('https://www.themealdb.com/images/media/meals/x.jpg', 'small'), 'https://www.themealdb.com/images/media/meals/x.jpg/small');
});

test('A19 l’emballage d’abord, puis le même ingrédient chez TheMealDB', () => {
  const image_url = 'https://images.openfoodfacts.org/a.jpg';
  assert.deepEqual(picturesOf({ name: 'Moussaka', key: 'aubergine', image_url }), [image_url, cutoutAddress('aubergine')]);
  assert.deepEqual(picturesOf({ name: 'Zorglub' }), []);
});

test('A19 aucune image inventée : chaque ingrédient de la table est dans data/ingredients.csv, et un mot n’en a qu’un', () => {
  const known = new Set(readFileSync('data/ingredients.csv', 'utf8').split('\n').map((line) => line.split(';')[0]));
  assert.deepEqual(Object.keys(CUTOUTS).filter((key) => key && !known.has(key)), []);
  const words = Object.values(CUTOUTS).flatMap((text) => text.trim().split(/\s+/));
  assert.deepEqual(words.filter((word, i) => words.indexOf(word) !== i), []);
});

test('A19 trente-huit aliments de Ciqual sur cent, au moins, ont leur photo détourée', () => {
  const db = new DatabaseSync('public/ciqual.sqlite', { readOnly: true });
  const names = db.prepare('SELECT name FROM food').all().map(({ name }) => name as string);
  db.close();
  assert.equal(names.length, 3484);
  const share = names.filter(cutoutOf).length / names.length;
  assert.ok(share >= 0.38, `${(100 * share).toFixed(1)} %`);
});

test('A19 l’image est celle de l’aliment, au pluriel, avec accents, ou derrière son morceau', () => {
  const cases: [string, string][] = [
    ['Oeuf cru', 'egg'], ['Œufs brouillés', 'egg'], ['Riz blanc, cuit, sans sel ajouté', 'rice'], ['Pâtes sèches, standard, cuites, sans sel ajouté', 'farfalle'],
    ['Pain (aliment moyen)', 'bread'], ['Tomates', 'tomato'], ['Poulet rôti', 'chicken'], ['Blanc de poulet', 'chicken breast'], ['Poulet, filet sans peau cru', 'chicken breast'],
    ['Bœuf haché, 15 %', 'minced beef'], ['Boeuf, steak haché 5% MG cru', 'minced beef'], ['Boeuf, faux-filet cru', 'beef'], ['Rôti de porc', 'pork'],
    ['Pavé de saumon', 'salmon'], ['Thon, au naturel, appertisé, égoutté', 'tuna'], ['Tranche de jambon', 'ham'], ['Yaourt grec', 'greek yogurt'],
    ['Lait demi-écrémé, UHT', 'milk'], ['Fromage de chèvre', 'goats cheese'], ['Beurre doux', 'butter'], ["Huile d'olive vierge extra", 'olive oil'], ['Pomme', 'apples'],
    ['Haricots verts', 'green beans'], ['Haricot rouge, cuit', 'kidney beans'], ['Pomme de terre, cuite (aliment moyen)', 'potatoes'], ['Patate douce', 'sweet potatoes'],
    ['Noix', 'walnuts'], ['Noix de coco', 'desiccated coconut'], ['Lait de coco', 'coconut milk'], ['Beurre de cacahuète', 'peanut butter'], ['Amandes', 'almonds'],
    ['Abricot, dénoyauté, cru', 'apricot'], ['Abricot, dénoyauté, sec', 'dried apricots'], ['Saumon, élevage, fumé', 'smoked salmon'], ['Pain de mie complet', 'wholegrain bread'],
    ['Lentille verte, bouillie', 'french lentils'], ['Pois chiches', 'chickpeas'], ['Chocolat noir', 'dark chocolate'], ['Miel', 'honey'],
  ];
  for (const [name, key] of cases) assert.equal(cutoutOf(name), key, name);
});

test('A19 un aliment qui commence comme un autre n’en prend pas l’image', () => {
  const none = `Pâté de foie, Pâte à tartiner, Pain d'épices, Pain au chocolat, Jus de pomme, Compote de pommes, Tarte aux pommes, Pomme cannelle, Riz au lait,
    Riz cantonais, Chou-fleur, Chou de Bruxelles, Chou à la crème, Crème dessert vanille, Crème de marrons, Eau-de-vie, Œufs de lompe, Fromage de tête,
    Noix de Saint-Jacques, Tomates farcies, Bœuf bourguignon, Chips saveur poulet, Soupe à la tomate, Lait de poule, Salade de fruits, Coeur de boeuf, Marron glacé,
    Haricot flageolet vert, Salade César, Viande de chèvre, Crème de maïs`;
  for (const name of none.split(/,\s+/)) assert.equal(cutoutOf(name), null, name);
  assert.equal(cutoutOf('Huile de noix'), 'oil');
});
