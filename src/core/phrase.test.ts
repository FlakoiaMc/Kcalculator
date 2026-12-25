import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountOf, knownIn, parsePhrase, type Said } from './phrase.ts';
import { prepare } from './search.ts';
import type { FoodUnit } from './types.ts';

const foods = [
  'Pomme de terre, cuite (aliment moyen)', 'Pain au chocolat, artisanal', 'Riz blanc, cuit', 'Lentille, bouillie', 'Pain (aliment moyen)',
  ...['Boeuf, steak haché, cuit', 'Frites de pommes de terre, surgelées', 'Tomate, crue', 'Sandwich panini, mozzarella, tomates', 'Mozzarella'],
  ...['Saucisse aux lentilles, préemballé', 'Saucisse (aliment moyen)', 'Fromage frais type petit suisse, nature', 'Pomme, chair et peau, crue'],
  'Haricot vert, cuit', 'Poulet, viande crue',
].map((label) => prepare({ label, group: '02', subgroup: null }));
const known = knownIn(foods);

/** « 2 | tranche | pain » : quantité, unité, nom ; « - » pour ce qui n'est pas dit. */
const said = (text: string, within?: typeof known) =>
  parsePhrase(text, within).map(({ quantity, unit, name, heard }) => `${quantity ?? '-'} | ${unit ?? '-'} | ${heard ?? name}`);

const PHRASES: Record<string, string[]> = {
  '2 œufs, 150 g de riz et une tomate': ['2 | - | œufs', '150 | g | riz', '1 | - | tomate'],
  'deux œufs cent cinquante grammes de riz blanc une tomate et demie': ['2 | - | œufs', '150 | g | riz blanc', '1.5 | - | tomate'],
  'un bol de soupe avec 2 tranches de pain': ['1 | bol | soupe', '2 | tranche | pain'],
  "j'ai mangé 1/2 avocat et un verre de lait": ['0.5 | - | avocat', '1 | verre | lait'],
  "3 cuillères à soupe d'huile d'olive": ["3 | cuillere_a_soupe | huile d'olive"],
  'steak frites': ['- | - | steak frites'],
  'Deux oeufs une tranche de jambon un yaourt nature': ['2 | - | oeufs', '1 | tranche | jambon', '1 | - | yaourt nature'],
  'ce midi une assiette de pâtes à la bolognaise et une pomme': ['1 | assiette | pâtes à la bolognaise', '1 | - | pomme'],
  'Hier soir j’ai pris une part de pizza et un verre de vin rouge': ['1 | part | pizza', '1 | verre | vin rouge'],
  'un pain au chocolat et un café au lait': ['1 | - | pain au chocolat', '1 | - | café au lait'],
  '200g de pommes de terre, 1 càs de beurre': ['200 | g | pommes de terre', '1 | cuillere_a_soupe | beurre'],
  "2 c. à s. d'huile et 1 c à c de moutarde": ['2 | cuillere_a_soupe | huile', '1 | cuillere_a_cafe | moutarde'],
  '1 cas de miel 2 càc de sucre': ['1 | cuillere_a_soupe | miel', '2 | cuillere_a_cafe | sucre'],
  'deux cuillerées à café de confiture': ['2 | cuillere_a_cafe | confiture'],
  '25 cl de lait, 1,5 kg de carottes et 0.5 l de soupe': ['250 | ml | lait', '1500 | g | carottes', '500 | ml | soupe'],
  'un demi-avocat et trois quarts de baguette': ['0.5 | - | avocat', '0.75 | - | baguette'],
  'une demie pomme un quart de melon la moitié d’une poire': ['0.5 | - | pomme', '0.25 | - | melon', '0.5 | - | poire'],
  '½ avocat et 1 ½ banane': ['0.5 | - | avocat', '1.5 | - | banane'],
  'un verre et demi de lait': ['1.5 | verre | lait'],
  'quelques fraises et une poignée d’amandes': ['3 | - | fraises', '1 | poignee | amandes'],
  'vingt et une cerises': ['21 | - | cerises'],
  'quatre-vingt-dix grammes de pâtes': ['90 | g | pâtes'],
  'deux cent cinquante grammes de fromage blanc soixante-quinze grammes de muesli': ['250 | g | fromage blanc', '75 | g | muesli'],
  'mille grammes de tomates': ['1000 | g | tomates'],
  'cent vingt-cinq grammes de saumon cent grammes de riz deux cents grammes de courgettes': [
    ...['125 | g | saumon', '100 | g | riz', '200 | g | courgettes'],
  ],
  'poulet 200 g riz 150 g': ['200 | g | poulet', '150 | g | riz'],
  'Riz (150 g), poulet : 120 g': ['150 | g | Riz', '120 | g | poulet'],
  'deux steaks de 150 g': ['300 | g | steaks'],
  'du riz du poulet et des haricots verts': ['- | - | riz', '- | - | poulet', '- | - | haricots verts'],
  'de la salade avec de l’huile': ['- | - | salade', '- | - | huile'],
  'un yaourt à 0 % et 100 g de fromage blanc 3,2 %': ['1 | - | yaourt à 0 %', '100 | g | fromage blanc 3,2 %'],
  'une pizza quatre fromages': ['1 | - | pizza quatre fromages'],
  'une tranche de quatre-quarts plus un mille-feuille': ['1 | tranche | quatre quarts', '1 | - | mille feuille'],
  'pâtes aux trois fromages': ['- | - | pâtes aux trois fromages'],
  'un pot-au-feu puis un pot de yaourt': ['1 | - | pot-au-feu', '1 | pot | yaourt'],
  'un pot au feu': ['1 | - | pot au feu'],
  'un grand verre de jus d’orange et une grosse tranche de pain': ["1 | verre | jus d'orange", '1 | tranche | pain'],
  'bol de céréales': ['1 | bol | céréales'],
  'un peu de beurre et une dizaine de radis': ['- | - | beurre', '10 | - | radis'],
  'xyzzy': ['- | - | xyzzy'],
  'à 13h30 2 œufs\nune banane.': ['2 | - | œufs', '1 | - | banane'],
  'un quart d’une pizza': ['0.25 | - | pizza'],
  'deux tartines et une assiette': ['2 | tranche | pain', '1 | - | assiette'],
  'œufs x2': ['2 | - | œufs'],
  '2 ou 3 noix': ['2.5 | - | noix'],
  'un yaourt sans sucre': ['1 | - | yaourt sans sucre'],
  'un bol de lait demi-écrémé': ['1 | bol | lait demi écrémé'],
  'lait 1/2 écrémé et beurre demi-sel': ['- | - | lait demi écrémé', '- | - | beurre demi sel'],
  '1 kg 200 de pommes de terre': ['1200 | g | pommes de terre'],
  'un kilo deux cents de carottes et 1 kg 2 œufs': ['1200 | g | carottes', '2 | - | œufs'],
  '1 l 5 de lait, 1 l 50 cl d’eau': ['1500 | ml | lait', '1500 | ml | eau'],
  'un kilo et demi de tomates': ['1500 | g | tomates'],
  'pommes de terre 1 kg 200 g': ['1200 | g | pommes de terre'],
  '2 fois 100 g de riz': ['200 | g | riz'],
  '2x100g de yaourt et 3 × 2 tranches de jambon': ['200 | g | yaourt', '6 | tranche | jambon'],
  'riz 100 g x 2': ['200 | g | riz'],
  'deux fois du riz': ['2 | - | riz'],
  "le matin j'ai pris un café le soir une pomme": ['1 | - | café', '1 | - | pomme'],
  "dans la soirée un thé, l'après-midi une poire": ['1 | - | thé', '1 | - | poire'],
  'salade du soir': ['- | - | salade du soir'],
  'deux tartines beurrées': ['2 | tranche | pain'],
  'trois tartines de confiture': ['3 | tranche | pain', '- | - | confiture'],
  "un filet d'huile et un filet de poulet": ['1 | filet | huile', '1 | - | filet de poulet'],
  'une livre de pain et une demi-livre de fraises': ['500 | g | pain', '250 | g | fraises'],
  'une noisette de beurre et dix noisettes': ['1 | noisette | beurre', '10 | - | noisettes'],
  'trois quarts de litre de lait et un quart de tomate': ['750 | ml | lait', '0.25 | - | tomate'],
  'un café tartine beurrée': ['1 | - | café', '1 | tranche | pain'],
  "une demi-douzaine d'huîtres": ['6 | - | huîtres'],
  '150 g de riz non 200 g de riz et du poulet': ['200 | g | riz', '- | - | poulet'],
  'deux yaourts non pardon un seul yaourt et une poire': ['1 | - | yaourt', '1 | - | poire'],
  'euh une pomme enfin deux pommes': ['2 | - | pommes'],
  'une soupe un steak et enfin une pomme': ['1 | - | soupe', '1 | - | steak', '1 | - | pomme'],
  'deux pommes, non, trois': ['3 | - | pommes'],
  '150 g de riz non des pâtes': ['150 | g | pâtes'],
  'un yaourt non sucré': ['1 | - | yaourt non sucré'],
  'pas de dessert juste un café': ['1 | - | café'],
  'une pomme sans dessert': ['1 | - | pomme sans dessert'],
  'une pomme, sans dessert': ['1 | - | pomme'],
  'un steak pas de frites et de l’eau': ['1 | - | steak', '- | - | eau'],
  "j'ai sauté le petit déjeuner puis midi une salade de pâtes": ['1 | - | salade de pâtes'],
  'un demi et une pinte de bière': ['1 | demi | bière', '1 | pinte | bière'],
  'un demi citron et une demi-baguette': ['0.5 | - | citron', '0.5 | - | baguette'],
  'une glace deux boules vanille chocolat': ['2 | boule | glace vanille chocolat'],
  'omelette de trois œufs': ['3 | oeuf | omelette'],
  'un menu kebab avec frites': ['1 | - | kebab', '- | - | frites'],
  'une demi avocat sur du pain grillé': ['0.5 | - | avocat', '- | - | pain grillé'],
  'quelques cacahuètes': ['19 | - | cacahuètes'],
  '  ,, et ': [],
  'deux': [],
  '': [],
};
for (const [text, lines] of Object.entries(PHRASES)) test(`A16 « ${text} »`, () => assert.deepEqual(said(text), lines));

const LOOKED_UP: Record<string, string[]> = {
  'saucisse et lentilles': ['- | - | saucisse et lentilles'],
  'riz et lentilles': ['- | - | riz', '- | - | lentilles'],
  'tomate et mozzarella': ['- | - | tomate', '- | - | mozzarella'],
  '100 g de saucisse et 2 lentilles': ['100 | g | saucisse', '2 | - | lentilles'],
  'steak frites': ['- | - | steak', '- | - | frites'],
  'riz poulet haricots verts': ['- | - | riz', '- | - | poulet', '- | - | haricots verts'],
  'une pomme de terre': ['1 | - | pomme de terre'],
  'une petite pomme et un petit suisse': ['1 | - | pomme', '1 | - | petit suisse'],
  '2 tartines de pain pomme de terre': ['2 | tranche | pain', '- | - | pomme de terre'],
  'salade de tomate riz': ['- | - | salade de tomate riz'],
  'riz de mamie': ['- | - | riz de mamie'],
};
for (const [text, lines] of Object.entries(LOOKED_UP)) test(`A16 dans la base « ${text} »`, () => assert.deepEqual(said(text, known), lines));

test('A16 on cherche ce que la base connaît, sans oublier ce qui a été dit', () => {
  const look = (text: string) => parsePhrase(text, known).map(({ name, heard, missing }) => [name, heard, missing]);
  assert.deepEqual(look('riz de mamie'), [['riz', 'riz de mamie', undefined]]);
  assert.deepEqual(look('du poullet'), [['poullet', undefined, undefined]]); // une faute se pardonne
  assert.deepEqual(look('deux poulpes'), [['poulpes', undefined, true]]); // un autre mot, non
  assert.deepEqual(look('xyzzy'), [['xyzzy', undefined, true]]);
});

test('A16 une marque ou un plat que l’utilisateur a dans sa base est le sien', () => {
  const own = knownIn(['Oreo Original', 'Tacos maison'].map((label) => prepare({ label, group: null, subgroup: null })));
  assert.deepEqual(parsePhrase('trois oreo et un tacos', own).map(({ name, missing }) => [name, missing]), [['oreo', undefined], ['tacos', undefined]]);
});

const unit = (kind: FoodUnit['kind'], label: string, amount: number): FoodUnit => ({ kind, label, amount, position: 0, origin: 'reference' });
const amount = (item: Omit<Said, 'name'>, units: FoodUnit[] = [], basis: 'g' | 'ml' | 'piece' = 'g') => {
  const { quantity, origin } = amountOf({ name: '', ...item }, { basis, units, group: null });
  return [quantity.quantity, quantity.unit_label, quantity.unit_amount, origin];
};

test('A16 une mesure connue de la fiche se convertit par elle', () => {
  assert.deepEqual(amount({ quantity: 2, unit: 'verre' }, [unit('verre', 'verre de lait, 20 cl', 206)]), [2, 'verre de lait, 20 cl', 206, 'given']);
  assert.deepEqual(amount({ quantity: 2, unit: null }, [unit('piece', 'œuf sans coquille', 50)]), [2, 'œuf sans coquille', 50, 'given']);
  assert.deepEqual(amount({ quantity: 1, unit: 'pot' }, [unit('piece', 'yaourt (pot)', 125)]), [1, 'yaourt (pot)', 125, 'given']);
  assert.deepEqual(amount({ quantity: 1, unit: 'assiette' }, [unit('autre', 'assiette de pâtes cuites', 200)]), [1, 'assiette de pâtes cuites', 200, 'given']);
});

test('A16 « 1/2 avocat » se compte sur l’avocat entier, la fiche donnât-elle sa moitié', () => {
  assert.deepEqual(amount({ quantity: 0.5, unit: null }, [unit('autre', '½ avocat', 75)]), [0.5, 'avocat', 150, 'given']);
});

test('A16 sinon des poids usuels, signalés comme supposés', () => {
  assert.deepEqual(amount({ quantity: 3, unit: 'cuillere_a_soupe' }), [3, 'cuillère à soupe', 15, 'assumed']);
  assert.deepEqual(amount({ quantity: 1, unit: 'verre' }), [1, 'verre', 200, 'assumed']);
  assert.deepEqual(amount({ quantity: 1, unit: 'bol' }), [1, 'bol', 250, 'assumed']);
  assert.deepEqual(amount({ quantity: 2, unit: 'tranche' }), [2, 'tranche', 30, 'assumed']);
  assert.deepEqual(amount({ quantity: 2, unit: null }), [100, 'g', 1, 'assumed']);
});

test('A16 un poids dit reste tel quel ; une quantité tue prend la mesure habituelle', () => {
  assert.deepEqual(amount({ quantity: 150, unit: 'g' }), [150, 'g', 1, 'given']);
  assert.deepEqual(amount({ quantity: 250, unit: 'ml' }), [250, 'ml', 1, 'given']);
  assert.deepEqual(amount({ quantity: null, unit: null }, [unit('bol', 'bol de riz cuit', 150)]), [1, 'bol de riz cuit', 150, 'assumed']);
  const last = { quantity: 125, unit_label: 'g', unit_amount: 1 };
  assert.deepEqual(amountOf({ name: 'riz', quantity: null, unit: null }, { basis: 'g', units: [], group: null, usual: last }), { quantity: last, origin: 'assumed' });
});

test('A16 une fiche à la pièce ne se pèse pas : une pièce, à relire', () => {
  assert.deepEqual(amount({ quantity: 150, unit: 'g' }, [], 'piece'), [1, 'pièce', 1, 'assumed']);
  assert.deepEqual(amount({ quantity: 2, unit: null }, [], 'piece'), [2, 'pièce', 1, 'given']);
});

const named = (name: string, item: Omit<Said, 'name'>, units: FoodUnit[] = [], group: string | null = null) => {
  const { quantity, origin } = amountOf({ name, ...item }, { basis: 'g', units, group });
  return [quantity.quantity, quantity.unit_label, quantity.unit_amount, origin];
};

test('A16 un compte prend la pièce de la fiche, puis le poids usuel, jamais un contenant', () => {
  const ten = { quantity: 10, unit: null };
  assert.deepEqual(named('noisettes', ten), [10, 'noisette', 1, 'assumed']);
  assert.deepEqual(named('amandes', ten, [unit('poignee', "poignée d'amandes", 30)]), [10, 'amande', 1.2, 'assumed']);
  assert.deepEqual(named('tomates cerises', ten, [unit('piece', 'tomate cerise', 15)]), [10, 'tomate cerise', 15, 'given']);
  assert.deepEqual(named('épinards', ten, [unit('poignee', "poignée d'épinards", 20)]), [1, "poignée d'épinards", 20, 'assumed']);
  assert.deepEqual(named('xyzzy', { quantity: 0.5, unit: null }), [50, 'g', 1, 'assumed']);
});

test('A16 une quantité tue de gras, de sauce ou de sucre est une petite dose', () => {
  const none = { quantity: null, unit: null };
  assert.deepEqual(named('beurre', none, [], '09'), [10, 'g', 1, 'assumed']);
  assert.deepEqual(named('sauce blanche', none, [], '10'), [15, 'g', 1, 'assumed']);
  assert.deepEqual(named('sel', none, [], '10'), [1, 'g', 1, 'assumed']);
  assert.deepEqual(named('fromage blanc', none), [100, 'g', 1, 'assumed']);
  assert.deepEqual(named('riz', none), [100, 'g', 1, 'assumed']);
});
