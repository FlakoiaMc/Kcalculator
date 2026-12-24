/** Le fichier livré, public/ciqual.sqlite : à refaire par « npm run ciqual » si un de ces tests échoue. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import type { Db } from '../../src/db/db.ts';
import { prepare, search } from '../../src/core/search.ts';
import { CIQUAL_VERSION } from '../../src/db/ciqual-version.ts';
import { openNode } from '../../src/db/node.ts';
import { readUnits } from './units.ts';

const reference = new URL('../../doc/specs/reference/base/', import.meta.url);
/** Là où ce relevé s'écarte du fichier de l'Anses, relu : c'est le fichier qui vaut. */
const CORRECTED: Record<string, object> = {
  '32140': { food_group: '07' }, // flocons d'avoine : céréales de petit-déjeuner pour Ciqual, relevés en 03
  '18018': { protein: 0.000026, fat: 0.000023, fiber: 0.000057 }, // cola : relevé arrondi à zéro
};

let db: Db;
before(() => {
  db = openNode('public/ciqual.sqlite');
});
after(() => db.close());

test('A1 la table entière est là, sous la version que lit l’application', async () => {
  assert.deepEqual(await db.all('SELECT count(*) AS foods FROM food'), [{ foods: 3484 }]);
  assert.deepEqual(await db.all('SELECT * FROM meta'), [{ key: 'version', value: CIQUAL_VERSION }]);
});

test('A2 les 46 aliments relevés à la main dans la table 2025 y sont à l’identique', async () => {
  const { aliments } = JSON.parse(readFileSync(new URL('corpus_reel_2025.json', reference), 'utf8'));
  assert.equal(aliments.length, 46);
  for (const { code, libelle, groupe, sous_groupe, kcal, proteines, glucides, lipides, fibres, sucres } of aliments)
    assert.deepEqual(
      await db.all('SELECT name, food_group, food_subgroup, kcal, protein, carbs, fat, fiber, sugars FROM food WHERE code = ?', [code]),
      [{
        name: libelle, food_group: groupe, food_subgroup: sous_groupe ?? null,
        kcal, protein: proteines, carbs: glucides, fat: lipides, fiber: fibres, sugars: sucres, ...CORRECTED[code],
      }],
    );
});

test('A3 une valeur que Ciqual ne donne pas est NULL, jamais zéro', async () => {
  assert.deepEqual(await db.all("SELECT name, kcal, fat FROM food WHERE code = '20040'"), [
    { name: 'Poireau, cuit', kcal: null, fat: 0 },
  ]);
});

test('A5 les cinquante mesures tiennent chacune à un aliment dont les calories sont connues', async () => {
  assert.deepEqual(
    await db.all('SELECT count(*) AS units, count(kcal) AS known FROM food_unit LEFT JOIN food USING (code)'),
    [{ units: 50, known: 50 }],
  );
});

test('A5 chaque mesure du fichier livré est celle de unites.csv, ligne à ligne', async () => {
  const codes = new Set((await db.all<{ code: string }>('SELECT code FROM food')).map(({ code }) => code));
  const expected = readUnits(readFileSync(new URL('unites.csv', reference), 'utf8'), codes);
  const order = 'ORDER BY position, code, label';
  assert.deepEqual(await db.all(`SELECT code, label, kind, amount, position FROM food_unit ${order}`), expected);
});

test('A6 les calories de toute la table suivent 4P + 4G + 9L + 2 × fibres, alcools et édulcorants à part', async () => {
  const foods = await db.all<{ code: string; name: string; food_group: string; kcal: number; protein: number; carbs: number; fat: number; fiber: number | null }>(
    'SELECT * FROM food WHERE kcal + protein + carbs + fat IS NOT NULL',
  );
  assert.equal(foods.length, 3323);
  const away = foods.filter(({ kcal, protein, carbs, fat, fiber }) => {
    const computed = 4 * protein + 4 * carbs + 9 * fat + 2 * (fiber ?? 0);
    return Math.abs(kcal - computed) > Math.max(20, 0.15 * kcal);
  });
  // L'alcool et les polyols portent des calories que la table livrée ne garde pas à part.
  const others = away.filter(({ name, food_group }) => food_group !== '06' && !/alcool|rhum|sans sucres|teneur en sucres/.test(name));
  assert.deepEqual(others.map(({ code, name }) => [code, name]), []);
  // Une boisson sans alcool n'a pas cette excuse : moins de calories que le calcul n'arrive jamais chez elles.
  const drinks = away.filter(({ food_group }) => food_group === '06');
  assert.deepEqual(drinks.filter(({ kcal, protein, carbs, fat }) => kcal < 4 * protein + 4 * carbs + 9 * fat), []);
  assert.deepEqual([away.length, drinks.length], [45, 39]);
});

/** Le premier résultat doit être l'aliment courant ; un écart se corrige dans les listes de mots de search.ts. */
async function checkFirst(expected: Record<string, string>) {
  const foods = await db.all<{ name: string; food_group: string; food_subgroup: string | null }>('SELECT * FROM food');
  const index = foods.map((food) => prepare({ label: food.name, group: food.food_group, subgroup: food.food_subgroup }));
  const found = Object.keys(expected).map((query) => [query, search(query, index, 1)[0]?.item.label]);
  assert.deepEqual(Object.fromEntries(found), expected);
}

test('A8 les douze requêtes de test_recherche.py donnent d’abord l’aliment courant', () =>
  checkFirst({
    tomate: 'Tomate sans précision, crue (aliment moyen)',
    riz: 'Riz blanc, cuit, sans sel ajouté',
    poulet: 'Poulet, viande et peau rôties/cuites au four',
    œuf: 'Oeuf cru',
    pâtes: 'Pâtes sèches, standard, cuites, sans sel ajouté',
    pain: 'Pain (aliment moyen)',
    lait: 'Lait demi-écrémé (aliment moyen)',
    yaourt: 'Yaourt ou lait fermenté, nature',
    comté: 'Comté',
    saumon: 'Saumon, cuit, sans précision (aliment moyen)',
    pomme: 'Pomme, chair et peau, crue',
    'blanquette de veau': 'Blanquette de veau, préemballée',
  }));

test('A8 les mots de tous les jours aussi', () =>
  checkFirst({
    amandes: 'Amande, avec peau, sans sel ajouté',
    avocat: 'Avocat, chair sans peau, sans noyau, cru',
    baguette: 'Pain blanc (par ex. : baguette, boule…)',
    banane: 'Banane, chair sans peau, crue',
    beurre: 'Beurre ou assimilé sans précision sur la teneur en matière grasse, doux (aliment moyen)',
    bière: 'Bière "coeur de marché" (4-5° alcool)',
    biscottes: 'Biscotte classique',
    biscuits: 'Biscuit sec, sans précision',
    'blanc de poulet': 'Poulet, filet sans peau grillé/poêlé',
    blé: 'Blé dur (grains entiers), précuit, cuit, sans sel ajouté',
    'boeuf bourguignon': 'Boeuf bourguignon, préemballé',
    'brochette de boeuf': 'Brochette de boeuf, cuite',
    'brochette de poulet': 'Brochette de volaille, cuite',
    café: 'Café, instantané, sans sucres ajoutés, prêt à boire',
    'café crème': 'Café au lait, café crème ou cappuccino, instantané ou non, sans sucres ajoutés, prêt à boire',
    cappuccino: 'Café au lait, café crème ou cappuccino, instantané ou non, sans sucres ajoutés, prêt à boire',
    carotte: 'Carotte, crue',
    céleri: 'Céleri branche, cuit (aliment moyen)',
    cerises: 'Ceriser, chair et peau, sans noyau, crue',
    champignons: 'Champignon, tout type, cru',
    'champignons cuits': "Champignon de Paris ou champignon de couche, bouilli/cuit à l'eau",
    chips: 'Chips de pommes de terre nature ou aromatisées',
    chocolat: 'Chocolat, tablette (aliment moyen)',
    ciboulette: 'Ciboule ou ciboulette, fraîche',
    coca: 'Cola, sucré',
    'coca zéro': 'Cola, sans sucres ajoutés, avec édulcorants',
    'crème entière': 'Crème 30% MG, fluide, UHT',
    'crème fraîche': 'Crème ou spécialité à base de crème légère, sans précision sur la teneur en matière grasse (aliment moyen)',
    eau: 'Eau minérale (aliment moyen)',
    'éclair au chocolat': 'Éclair',
    faisselle: 'Faisselle, 6% MG environ',
    farine: 'Farine de blé tendre ou froment T55 (pour pains)',
    'farine de riz': 'Farine de riz',
    "flocons d'avoine": "Flocons d'avoine",
    frites: 'Frites de pommes de terre, surgelées, rôties/cuites au four',
    'fromage blanc': 'Fromage blanc, nature ou aux fruits (aliment moyen)',
    'fromage de chèvre': 'Fromage de chèvre bûche',
    'fromage râpé': 'Emmental ou emmenthal, râpé',
    'galette des rois': 'Galette des rois feuilletée, fourrée frangipane, et Pithiviers',
    'glace à la vanille': 'Glace ou crème glacée, bac ou pot (aliment moyen)',
    gnocchis: 'Gnocchi à la pomme de terre, cuit',
    granola: 'Muesli croustillant aux fruits à coque et/ou graines uniquement, non enrichi en vitamines et minéraux',
    'haricots verts': 'Haricot vert, cru',
    huile: 'Huile de colza',
    "huile d'olive": "Huile d'olive vierge extra",
    jambon: 'Jambon cuit, supérieur',
    'jambon blanc': 'Jambon cuit, supérieur',
    'jambon cru': 'Jambon cru',
    "jus d'orange": "Jus d'orange, pur jus",
    "lait d'amande": "Boisson à l'amande, préemballée (aliment moyen)",
    "lait d'avoine": "Boisson à l'avoine, nature, sans sucres ajoutés, non enrichie, préemballée",
    'lait de riz': 'Boisson au riz, nature, préemballée',
    'lait écrémé': 'Lait écrémé, UHT',
    lasagnes: 'Lasagnes ou canellonis à la viande (bolognaise), préemballés',
    melon: 'Melon cantaloup (par ex.: Charentais), chair sans peau, sans pépins, cru',
    merguez: 'Merguez, boeuf et mouton, cuite',
    noisettes: 'Noisette, sans sel ajouté',
    nouilles: 'Nouilles asiatiques cuisinées (boeuf, poulet, légumes…) non instantanées',
    'olives vertes': 'Olive verte, en saumure, égouttée',
    omelette: 'Omelette nature, faite maison',
    'pain aux céréales': 'Pain aux céréales et/ou graines',
    'pain complet': 'Pain complet ou intégral (à la farine T150)',
    'patate douce': 'Patate douce, cuite',
    pdt: 'Pomme de terre, cuite (aliment moyen)',
    'petit suisse': 'Fromage frais type petit suisse, nature, 10% MG environ',
    poire: 'Poire, chair et peau, crue',
    'poireaux cuits': "Poireau, bouilli/cuit à l'eau",
    poivron: 'Poivron rouge, cru',
    'poulet rôti': 'Poulet, viande et peau rôties/cuites au four',
    purée: 'Purée de pomme de terre (aliment moyen)',
    'riz au lait': 'Riz au lait vanille, cannelle ou nature, rayon frais',
    'salade de fruits': 'Salade de fruits, crue',
    'sauce tomate': 'Sauce tomate aux oignons, préemballée',
    saucisson: 'Saucisson sec',
    sel: 'Sel blanc alimentaire, iodé, non fluoré (marin, ignigène ou gemme)',
    'spaghetti bolognaise': 'Pâtes à la bolognaise (spaghetti, tagliatelles…), préemballées',
    'steak haché': 'Boeuf, steak haché, cuit (aliment moyen)',
    surimi: 'Surimi, bâtonnets, tranche ou râpé saveur crabe',
    tartiflette: 'Tartiflette (pommes de terre, reblochon, lardons…), préemballée',
    thé: 'Thé infusé, sans sucres ajoutés',
    thon: 'Thon, rôti/cuit au four',
    'thon en boîte': 'Thon, au naturel, appertisé, égoutté',
    tomates: 'Tomate sans précision, crue (aliment moyen)',
    'vin blanc': 'Vin blanc sec',
  }));
