import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { categoriesOf } from './categories.ts';
import type { Dish, DishLine, FodmapRule, Ingredient } from './dish.ts';
import type { Family } from './family.ts';
import { adapt, admits, checkFodmap, choose, type FodmapChoices, readFodmap, readSwaps, type SwapFood } from './fodmap.ts';
import { NUTRIENTS, type Values } from './types.ts';

const read = (file: string) => readFileSync(new URL(`../../doc/specs/v2/reference/${file}`, import.meta.url), 'utf8');
const RULES = readFodmap(read('fodmap.csv'));

interface Extra {
  key?: string;
  raw?: number;
  family?: Family | null;
  amounts?: Partial<Values>;
}

/** Une ligne d'une part. `fodmap` : son nom dans la liste ; null : la table des ingrédients ne lui en donne pas. */
function line(name: string, grams: number | null, fodmap: string | null = name.toLowerCase(), extra: Extra = {}): DishLine {
  const { key = 'x', raw = grams, family = 'other', amounts } = extra;
  const ingredient: Ingredient = {
    ...{ key, name, base: name.toLowerCase(), raw: '1', served: '2' },
    ...{ ml: null, piece: null, measures: {}, cupboard: true, season: null, fodmap },
  };
  const values: Values = { kcal: 100, protein: 1, carbs: 1, fat: 1, fiber: 1, sugars: 1, salt: 1, ...amounts };
  return { name, ingredient, raw, grams, family, amounts: values };
}
const dish = (...lines: DishLine[]): Dish => ({ title: 'Essai', minutes: 20, kind: 'plat', lines });
const check = (plate: Dish, choices?: FodmapChoices) => checkFodmap(plate, RULES, choices);

/** Les noms de TheMealDB, puis ceux qu'une table ou l'utilisateur peut leur donner. */
const HIDDEN = [
  ...['garlic', 'garlics', 'garlic clove', 'garlic bulb', 'minced garlic', 'garlic granules', 'garlic powder', 'garlic sauce', 'ginger garlic paste'],
  ...['wild garlic leaves', 'onion', 'onions', 'red onions', 'chopped onion', 'ground onion', 'onion salt', 'spring onions', 'scallions', 'scallion heads'],
  ...['shallots', 'challots', 'leek'],
  ...['Ail', 'Gousse d’ail', 'Gousses d’ails', 'Têtes d’aulx', 'Sel à l’ail', "Huile d'olive à l'ail", 'Croûtons aillés', 'Sauce aïoli', 'Persillade'],
  ...['Oignon', 'Oignons rouges', 'Ognon', 'Sel d’oignon', 'Oignon nouveau', 'Ciboule', 'Cébette', 'Échalote', 'ÉCHALOTES', 'Échalion', 'Poireau', 'Blanc de poireaux'],
];

test('R16 zéro ail, oignon, échalote ou poireau, sous quelque nom de la liste que la table les range', () => {
  const admitted = RULES.filter(({ status }) => status !== 'non');
  assert.ok(admitted.length > 100);
  for (const { name: listed } of admitted)
    for (const name of HIDDEN)
      for (const hidden of [line(name, 1, listed), line('Assaisonnement', 1, listed, { key: name.toLowerCase() })]) {
        const { ok, lines } = check(dish(line('Riz', 50), hidden));
        assert.deepEqual([ok, lines[1]!.reason], [false, 'excluded'], `${name}, rangé sous « ${listed} »`);
      }
});

test('R16 zéro ail, oignon, échalote ou poireau : ni sous leur nom, ni en pincée, ni à poids nul', () => {
  const names = RULES.filter(({ name }) => /(^|[ '])ail\b|oignon|échalote|poireau/.test(name)).map(({ name, status }) => `${name} : ${status}`);
  assert.deepEqual(names, [
    ...["huile infusée à l'ail filtrée : oui", 'ail : non', 'ail en poudre : non', 'oignon : non', 'oignon en poudre : non', 'oignon nouveau : non'],
    ...['échalote : non', 'poireau : non'],
  ]);
  for (const name of names.slice(1).map((name) => name.replace(' : non', '')))
    for (const grams of [0, 0.1, 100]) assert.equal(check(dish(line('Riz', 50), line(name, grams))).ok, false, name);
});

test('R16 ne prend pas pour de l’ail ou de l’oignon ce qui n’en a pas', () => {
  const plate = dish(
    line('Ciboulette', 5, 'ciboulette', { key: 'chives' }),
    line('Ciboule ou ciboulette, fraîche', 5, 'ciboulette', { key: 'chopped chive' }),
    line('Vert de ciboule', 5),
    line("Huile infusée à l'ail filtrée", 5),
    line("Huile infusée à l'ail filtrée", 5, 'huile', { key: 'olive oil' }), // écrite dans une de mes recettes, fiche de l'huile d'olive
    line('Ailes de poulet', 150, 'poulet', { key: 'chicken wings' }),
    line('Volaille', 50, 'poulet'),
    line('Moutarde sans ail ni oignon', 5, 'moutarde', { key: 'mustard' }),
  );
  assert.equal(check(plate).admitted, 8);
});

test('R16 la liste se lit en entier, avec ses plafonds ; une ligne abîmée arrête tout', () => {
  assert.equal(RULES.length, 279);
  assert.equal(new Set(RULES.map(({ name }) => name)).size, 279);
  const rule = (wanted: string) => RULES.find(({ name }) => name === wanted);
  assert.deepEqual(rule('carotte'), { name: 'carotte', status: 'oui', cap: null });
  assert.deepEqual(rule('pois chiche en boîte, rincé'), { name: 'pois chiche en boîte, rincé', status: 'plafond', cap: 40 });
  assert.deepEqual(rule('moutarde'), { name: 'moutarde', status: 'etiquette', cap: null });
  for (const bad of ['ail;nom;;M', 'tomate;plafond;;C', 'tomate;plafond;beaucoup;C', 'riz;oui;60;C', ';oui;;C']) {
    assert.throws(() => readFodmap(`ingredient;statut;plafond_g;sources\n${bad}`), /ligne illisible/, bad);
  }
});

const salmon = [
  line('Saumon', 130),
  line('Quinoa', 150),
  line('Brocoli', 75),
  line("Huile d'olive", 10, 'huile'),
  line('Amandes', 10, 'amande'),
  line('Citron', 20),
  line('Aneth', 2),
];

test('R16 « 7 sur 7 » : chaque ligne est connue comme pauvre, plafonds compris', () => {
  const { ok, admitted, lines, labels } = check(dish(...salmon));
  assert.deepEqual([ok, admitted, lines.length, labels], [true, 7, 7, []]);
  assert.deepEqual(lines.map(({ reason }) => reason), ['listed', 'listed', 'capped', 'listed', 'capped', 'listed', 'listed']);
  assert.deepEqual([lines[2]!.cap, lines[0]!.cap], [75, null]);
});

test('R16 le plafond se compare au poids servi pour une part, au gramme près, tous endroits réunis', () => {
  const tomato = (...grams: number[]) => check(dish(line('Riz', 50), ...grams.map((g) => line('Tomate', g)))).lines.slice(1).map(({ reason }) => reason);
  assert.deepEqual(tomato(60), ['capped']);
  assert.deepEqual(tomato(60.1), ['over']);
  assert.deepEqual(tomato(20.1, 19.9, 20), ['capped', 'capped', 'capped']);
  assert.deepEqual(tomato(40, 21), ['over', 'over']);
  assert.equal(check(dish(line('Tomate', 60, 'tomate', { raw: 90 }))).ok, true); // cru, elle dépasse ; servie, non
  assert.equal(check(dish(line('Tomate', 61, 'tomate', { raw: 50 }))).ok, false);
});

test('R16 au-dessus de son plafond, une ligne dit tout ce que la part contient de cet aliment', () => {
  const { lines } = check(dish(line('Tomate', 40), line('Riz', 50), line('Tomates pelées', 21, 'tomate'), line('Licorne', 3)));
  assert.deepEqual(lines.map(({ served, cap }) => [served, cap]), [[61, 60], [50, null], [61, 60], [3, null]]);
});

test('R16 un seul doute refuse : absent de la liste, libellé vague, inconnu de la table, poids inconnu, aucune ligne', () => {
  const doubts: [DishLine, string][] = [
    [line('Poudre de licorne', 1), 'unlisted'],
    [line('Poivron', 50), 'unlisted'], // sans sa couleur
    [line('Épices du chef', 1, null), 'unlisted'],
    [{ ...line('Riz', 50), ingredient: null }, 'unlisted'],
    [line('Citron', null), 'weightless'],
    [line('Pâtes', 100), 'excluded'],
    [line('Champignon', 5), 'excluded'],
  ];
  for (const [doubt, reason] of doubts) {
    const { ok, admitted, lines } = check(dish(...salmon, doubt));
    assert.deepEqual([ok, admitted, lines.length, lines[7]!.reason], [false, 7, 8, reason], doubt.name);
  }
  assert.equal(check(dish()).ok, false);
});

test('R16 « Vérifie : moutarde sans ail ni oignon » : les étiquettes à lire, chacune une fois', () => {
  const { ok, labels, lines } = check(dish(line('Jambon blanc', 60, 'jambon'), line('Moutarde', 5), line('Moutarde à l’ancienne', 5, 'moutarde')));
  assert.deepEqual([ok, labels], [true, ['jambon', 'moutarde']]);
  assert.equal(lines[0]!.reason, 'label');
});

test('R16 « Modifier » écarte un aliment admis, ou réadmet un aliment écarté, celui-là seulement', () => {
  const reason = (one: DishLine, choices: FodmapChoices) => check(dish(one), choices).lines[0]!.reason;
  assert.equal(reason(line('Riz', 50), { riz: false }), 'excluded');
  assert.equal(reason(line('Riz', 50), { 'galette de riz': false }), 'listed');
  assert.equal(reason(line('Oignon', 50), { oignon: true }), 'listed');
  assert.equal(reason(line('Ail en poudre', 1), { ail: true }), 'excluded');
  assert.equal(reason(line('Oignon nouveau', 10, 'oignon nouveau', { key: 'spring onions' }), { 'oignon nouveau': true }), 'listed');
  assert.equal(reason(line('Sel à l’ail', 1, 'sel'), { ail: true }), 'listed');
  assert.equal(reason(line('Beurre à l’ail', 10, 'beurre'), { beurre: true }), 'excluded'); // l'ail, lui, reste écarté
});

test('R16 « Modifier » ne retient que ce qui change la liste : remis comme avant, un aliment n’y laisse rien', () => {
  const [rice, onion] = ['riz', 'oignon'].map((name) => RULES.find((rule) => rule.name === name)!) as [FodmapRule, FodmapRule];
  assert.deepEqual([admits(rice, {}), admits(onion, {})], [true, false]);
  const both = choose(choose({}, rice, false), onion, true);
  assert.deepEqual(both, { riz: false, oignon: true });
  assert.deepEqual([admits(rice, both), admits(onion, both)], [false, true]);
  assert.deepEqual(choose(both, rice, true), { oignon: true });
});

test('R16 réadmettre un aliment ne lève ni son plafond, ni son étiquette, ni un poids inconnu, et n’ajoute rien à la liste', () => {
  const choices = { tomate: true, moutarde: true, oignon: true, licorne: true };
  const lines = [line('Tomate', 80), line('Moutarde', 5), line('Oignon', null), line('Licorne', 5)];
  assert.deepEqual(check(dish(...lines), choices).lines.map(({ reason }) => reason), ['over', 'label', 'weightless', 'unlisted']);
});

const SWAPS = readSwaps(read('echanges.csv'));

test('R17 les treize échanges se lisent : ce qui se retire, poids, fiches et condition', () => {
  assert.equal(SWAPS.length, 13);
  const swap = (from: string) => SWAPS.find((one) => one.from.includes(from))!;
  const without = ['oignon', 'échalote', 'poireau', 'ail', 'ail en poudre', 'oignon en poudre'];
  assert.deepEqual(swap('ail'), { from: without, by: null, code: null, grams: null, condition: null });
  assert.deepEqual(swap('oignon nouveau'), { from: ['oignon nouveau'], by: 'ciboulette', code: '11003', grams: 10, condition: null });
  assert.deepEqual(swap('lait'), { from: ['lait'], by: 'lait sans lactose', code: null, grams: null, condition: null });
  assert.match(swap('farine de blé').condition!, /^sans levure de boulanger/);
  // Tout ce qui se remplace est écarté par la liste ; tout remplaçant y est admis, sauf le bouillon, qu'elle ne connaît pas.
  const status = (wanted: string | null) => RULES.find(({ name }) => name === wanted)?.status;
  assert.deepEqual(new Set(SWAPS.flatMap(({ from }) => from).map(status)), new Set(['non']));
  assert.deepEqual(SWAPS.filter(({ by }) => by && status(by) !== 'oui').map(({ by }) => by), ['bouillon sans ail ni oignon']);
});

/** Les vraies fiches des remplaçants. */
const base = new DatabaseSync(fileURLToPath(new URL('../../public/ciqual.sqlite', import.meta.url)), { readOnly: true });
const FAMILY_OF: Record<string, Family> = { 7130: 'refined_grain', 9341: 'whole_grain', 11003: 'other', 20086: 'vegetable', 20114: 'vegetable', 31034: 'sweet' };
const FOODS = new Map(
  Object.entries(FAMILY_OF).map(([code, family]) => {
    const food = base.prepare(`SELECT name, ${NUTRIENTS.join(', ')} FROM food WHERE code = ?`).get(code) as unknown as Omit<SwapFood, 'family'>;
    return [code, { ...food, family }];
  }),
);
const version = (plate: Dish, choices?: FodmapChoices) => adapt(plate, RULES, SWAPS, FOODS, choices);

test('R17 chaque fiche citée est celle du remplaçant, quinoa cuit et pleurote compris', () => {
  const cards = SWAPS.filter(({ code }) => code).map(({ by, code }) => [by, FOODS.get(code!)?.name]);
  assert.deepEqual(cards, [
    ['ciboulette', 'Ciboule ou ciboulette, fraîche'],
    ['pain sans gluten', 'Pain sans gluten, préemballé'],
    ['quinoa', "Quinoa, bouilli/cuit à l'eau, sans sel ajouté"],
    ["sirop d'érable", "Sirop d'érable"],
    ['poivron vert', 'Poivron vert, cuit'],
    ['pleurote', 'Champignon, pleurote, crue'],
  ]);
});

test('R17 un changement : l’omelette au lait prend un lait sans lactose, même poids et mêmes valeurs', () => {
  const [egg, milk, butter] = [line('Œuf', 100), line('Lait demi-écrémé', 30, 'lait', { key: 'milk', amounts: { kcal: 14 } }), line('Beurre', 5)];
  const { dish: made, changes, check: control } = version(dish(egg, milk, butter))!;
  assert.deepEqual(changes, [{ from: 'Lait demi-écrémé', to: 'Lait sans lactose', raw: 30, grams: 30 }]);
  assert.deepEqual([control.ok, control.admitted], [true, 3]);
  assert.deepEqual([made.lines[0], made.lines[2]], [egg, butter]); // le reste n'a pas bougé
  const { name, grams, amounts, ingredient } = made.lines[1]!;
  assert.deepEqual([name, grams, amounts], ['Lait sans lactose', 30, milk.amounts]);
  // Son image et sa fiche restent celles du lait ; au frigo, c'est lui qui peut manquer (F7).
  assert.deepEqual([ingredient!.key, ingredient!.served, ingredient!.base, ingredient!.cupboard], ['milk', '2', 'lait sans lactose', false]);
});

test('R17 deux changements : pâtes au bœuf, l’oignon part et les pâtes sont sans gluten', () => {
  const plate = dish(line('Spaghetti', 180, 'pâtes', { raw: 75 }), line('Bœuf haché', 100, 'bœuf'), line('Tomates pelées', 60, 'tomate en boîte'), line('Oignon', 40));
  const { dish: made, changes } = version(plate)!;
  assert.deepEqual(changes, [
    { from: 'Spaghetti', to: 'Pâtes sans gluten', raw: 75, grams: 180 },
    { from: 'Oignon', to: null, raw: null, grams: null },
  ]);
  assert.deepEqual(made.lines.map(({ name }) => name), ['Pâtes sans gluten', 'Bœuf haché', 'Tomates pelées']);
});

const sesame = [
  line('Poulet', 155),
  line('Riz blanc', 65, 'riz'),
  line('Ail', 5, 'ail', { key: 'garlic clove' }),
  line('Oignon nouveau', 15, 'oignon nouveau', { key: 'spring onions' }),
  line('Miel', 15, 'miel', { key: 'honey', amounts: { kcal: 49 } }),
];

test('R17 trois changements : le poulet au sésame de la maquette, calories refaites d’après les fiches', () => {
  const { dish: made, changes, check: control } = version(dish(...sesame))!;
  assert.deepEqual(changes, [
    { from: 'Ail', to: null, raw: null, grams: null },
    { from: 'Oignon nouveau', to: 'Ciboulette', raw: 10, grams: 10 }, // 10 g par part, quel que soit le poids de l'oignon
    { from: 'Miel', to: "Sirop d'érable", raw: 15, grams: 15 },
  ]);
  assert.equal(control.ok, true);
  // Une recette porte aussi ses totaux : la version ne garde pas ceux d'avant.
  const recipe = { ...dish(...sesame), totals: { kcal: 449 } };
  assert.deepEqual(Object.keys(version(recipe)!.dish).sort(), ['kind', 'lines', 'minutes', 'title']);
  const [, , chives, syrup] = made.lines;
  assert.ok(Math.abs(chives!.amounts.kcal! - 3.08) < 1e-9);
  assert.ok(Math.abs(syrup!.amounts.kcal! - 40.35) < 1e-9);
  assert.deepEqual([chives!.family, syrup!.family, syrup!.ingredient!.served], ['other', 'sweet', '31034']);
  // La version passe aussi le contrôle seule : rien n'y garde le nom de l'oignon.
  assert.equal(check(made).ok, true);
});

test('R17 chaque ligne de la version dit laquelle elle remplace, et si elle en garde la fiche', () => {
  const from = (plate: Dish) => version(plate)!.origins.map(({ index, same }) => `${index} ${same ? 'même fiche' : 'autre fiche'}`);
  assert.deepEqual(from(dish(...sesame)), ['0 même fiche', '1 même fiche', '3 autre fiche', '4 autre fiche']); // l'ail, 2, est parti
  assert.deepEqual(from(dish(line('Œuf', 100), line('Lait', 30))), ['0 même fiche', '1 même fiche']); // sans lactose, mêmes valeurs
});

test('R17 pas de version au-delà de trois changements ; un aliment à deux endroits n’en fait qu’un', () => {
  assert.equal(version(dish(...sesame, line('Lait', 50))), null);
  const twice = version(dish(...sesame, line('Gousse d’ail', 3, 'ail'), line('Cébettes', 10, 'oignon nouveau'), line('Miel de fleurs', 5, 'miel')))!;
  assert.deepEqual(twice.changes, [
    { from: 'Ail', to: null, raw: null, grams: null },
    { from: 'Oignon nouveau', to: 'Ciboulette', raw: 10, grams: 10 }, // une fois par part, pas à chaque endroit
    { from: 'Miel', to: "Sirop d'érable", raw: 20, grams: 20 },
  ]);
  assert.deepEqual(twice.dish.lines.map(({ name, grams }) => `${name} ${grams}`), [
    ...['Poulet 155', 'Riz blanc 65', 'Ciboulette 10', "Sirop d'érable 15", "Sirop d'érable 5"],
  ]);
});

test('R17 pas de version si rien n’est refusé, si un refus reste, ou s’il ne reste rien', () => {
  assert.equal(version(dish(...salmon)), null);
  const onion = line('Oignon', 40);
  for (const left of [line('Petit pois', 50), line('Tomate', 80), line('Citron', null), line('Licorne', 5), { ...line('Riz', 50), ingredient: null }]) {
    assert.equal(version(dish(line('Riz', 50), onion, left)), null, left.name);
  }
  assert.equal(version(dish(onion)), null);
  // Rangé sous « poulet », l'ail caché ne se retire pas : ce serait retirer le poulet.
  assert.equal(version(dish(line('Riz', 50), line('Poulet à l’ail', 150, 'poulet'))), null);
});

test('R17 ce qui se retire sans remplaçant pèse au plus le quart du plat : pas de soupe à l’oignon sans oignon', () => {
  const soup = (onion: number) => version(dish(line('Beurre', 20), line('Riz', 280), line('Oignon', onion)));
  assert.equal(soup(100)!.changes[0]!.to, null); // 100 g sur 400
  assert.equal(soup(101), null);
  // Remplacé, un aliment peut faire tout le plat : la semoule devient quinoa.
  assert.ok(version(dish(line('Semoule', 300, 'semoule'), line('Beurre', 10))));
  // Le poids cru de la part, celui qu'on cuisine.
  assert.equal(version(dish(line('Riz', 300, 'riz', { raw: 100 }), line('Oignon', 40))), null);
});

test('R17 un poids inconnu ne gêne pas ce qui se retire, mais ne se remplace pas', () => {
  const rice = line('Riz', 50);
  assert.deepEqual(version(dish(rice, line('Ail', null)))!.changes, [{ from: 'Ail', to: null, raw: null, grams: null }]);
  assert.deepEqual(version(dish(rice, line('Oignon nouveau', null)))!.changes, [{ from: 'Oignon nouveau', to: 'Ciboulette', raw: 10, grams: 10 }]);
  for (const name of ['Lait', 'Miel']) assert.equal(version(dish(rice, line(name, null))), null, name);
});

test('R17 la version refait aussi les catégories, et reste végétarienne si son bouillon était de légumes', () => {
  const plate = (stock: string) =>
    dish(
      line('Semoule', 200, 'semoule', { family: 'refined_grain', amounts: { kcal: 300, fiber: 3 } }),
      line('Carotte', 100, 'carotte', { family: 'vegetable' }),
      line('Bouillon', 100, 'bouillon', { key: stock }),
    );
  const categories = (one: Dish) => categoriesOf(one, { month: 12, seasons: {}, lowFodmap: false });
  assert.deepEqual(categories(plate('vegetable stock')), ['vegetarian', 'mediterranean']);
  // 200 g de quinoa cuit apportent 7,6 g de fibres, contre 3 pour la semoule.
  assert.deepEqual(categories(version(plate('vegetable stock'))!.dish), ['fiber', 'vegetarian', 'mediterranean']);
  assert.deepEqual(categories(version(plate('chicken stock'))!.dish), ['fiber', 'mediterranean']);
});

test('R17 la farine se remplace, sauf dans un pain ou avec de la levure de boulanger', () => {
  const [flour, sugar] = [line('Farine', 30, 'farine de blé'), line('Sucre', 20)];
  const yeast = (name: string, key: string) => line(name, 2, 'levure', { key });
  assert.equal(version(dish(flour, sugar))!.changes[0]!.to, 'Farine sans gluten');
  assert.equal(version(dish(flour, sugar, yeast('Levure chimique', 'baking powder')))!.changes.length, 1);
  assert.equal(version(dish(flour, sugar, yeast('Levure', 'fast action yeast'))), null);
  assert.equal(version(dish(flour, sugar, yeast('Levure boulangère sèche', 'x'))), null);
  assert.equal(version(dish(flour, sugar, { ...yeast('Sachet', 'x'), ingredient: { ...yeast('Sachet', 'x').ingredient!, base: 'levure de boulanger' } })), null);
  assert.equal(version({ ...dish(flour, sugar), kind: 'pain' }), null);
  // Une condition que l'appli ne connaît pas bloque l'échange.
  const strange = SWAPS.map((swap) => ({ ...swap, condition: swap.condition && 'un jour de pluie' }));
  assert.equal(adapt(dish(flour, sugar), RULES, strange, FOODS), null);
});

test('R17 le bouillon sans ail ni oignon passe, bien qu’absent de la liste', () => {
  const { changes, check: control } = version(dish(line('Carotte', 100), line('Bouillon de légumes', 200, 'bouillon', { key: 'vegetable stock' })))!;
  assert.deepEqual(changes, [{ from: 'Bouillon de légumes', to: 'Bouillon sans ail ni oignon', raw: 200, grams: 200 }]);
  assert.deepEqual([control.ok, control.admitted, control.labels], [true, 2, []]);
});

test('R17 la version suit « Modifier » : un remplaçant écarté ne remplace rien, un aliment réadmis ne se change pas', () => {
  const plate = dish(line('Semoule', 150), line('Agneau', 100), line('Oignon', 30));
  assert.deepEqual(version(plate)!.changes.map(({ to }) => to), ['Quinoa', null]);
  assert.ok(Math.abs(version(plate)!.dish.lines[0]!.amounts.kcal! - 223.5) < 1e-9); // 150 g de quinoa cuit, 149 kcal pour 100 g
  assert.equal(version(plate, { quinoa: false }), null);
  assert.deepEqual(version(plate, { oignon: true })!.changes.map(({ from }) => from), ['Semoule']);
  assert.equal(version(dish(line('Riz', 50), line('Oignon', 30)), { riz: false }), null);
});

test('R17 règle 3 : sans la fiche du remplaçant, ses valeurs sont inconnues, pas nulles', () => {
  const { lines } = adapt(dish(line('Riz', 50), line('Miel', 15)), RULES, SWAPS, new Map())!.dish;
  assert.deepEqual(new Set(Object.values(lines[1]!.amounts)), new Set([null]));
  assert.equal(lines[1]!.family, null);
});
