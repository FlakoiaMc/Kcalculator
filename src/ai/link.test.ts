import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiLink } from '../core/ai.ts';
import type { Ingredient } from '../core/dish.ts';
import { prepare } from '../core/search.ts';
import { createFood, foodItems } from '../db/foods.ts';
import { openSchema } from '../db/migrate.ts';
import { openNode } from '../db/node.ts';
import type { RecipeTables } from '../recipes/tables.ts';
import { AiError, type AiAnswer } from './client.ts';
import { addressOf, readRecipe, type LinkTools } from './link.ts';

const PAGE = 'https://exemple.fr/riz';
const part = (nom: string, etat: AiLink['ingredients'][number]['etat'], grammes: number, quantite = '') => ({ nom, termes: [], etat, quantite, grammes });
const LINK: AiLink = {
  ...{ statut: 'ok', message: '', titre: 'Riz à l’ail', portions: 4, portions_estimees: true, minutes: 25 },
  ingredients: [part('riz blanc', 'sec', 200, '200 g'), part('ail', 'cru', 10, '2 gousses')],
};
const NOTHING: AiLink = { ...LINK, statut: 'pas_de_recette', titre: '', portions: 0, minutes: 0, ingredients: [] };
const row = (key: string, base: string, raw: string, served: string): Ingredient => ({
  ...{ key, name: base, base, raw, served, ml: null, piece: null, measures: {}, cupboard: false, season: null, fodmap: null },
});
const TABLES: RecipeTables = {
  ingredients: [row('rice', 'riz', '1', '2'), row('garlic', 'ail', '3', '3'), row('ham', 'jambon', '6', '6')],
  ...{ recipes: [], seasons: {}, fodmap: [], swaps: [] },
};

/** Une petite base. `answer` : ce que Claude rend, usage par usage ; une erreur se lève. */
async function kitchen(answer: Partial<Record<'link' | 'choice', object | AiError>>, unread?: string) {
  const db = openNode();
  await openSchema(db);
  await db.script(`INSERT INTO food (source, source_code, name, food_group, kcal) VALUES
    ('ciqual', '1', 'Riz blanc, cru', '03', 350), ('ciqual', '2', 'Riz blanc, cuit', '03', 140), ('ciqual', '3', 'Ail, cru', '02', 110),
    ('ciqual', '4', 'Pois chiche, sec', '02', 350), ('ciqual', '5', 'Pois chiche, cuit', '02', 148),
    ('ciqual', '6', 'Jambon cuit', '04', 113), ('ciqual', '7', 'Jambon cru', '04', 239), ('ciqual', '8', 'Farine de blé T55', '03', 350), ('ciqual', '9', 'Farine de blé T110', '03', 343)`);
  const asked: { usage: string; text: string }[] = [];
  const tools: LinkTools = {
    db,
    foods: (await foodItems(db)).map((item) => prepare(item)),
    tables: TABLES,
    ask: async (usage, { text = '' }): Promise<AiAnswer> => {
      asked.push({ usage, text });
      const said = answer[usage as 'link' | 'choice'] ?? new AiError('offline');
      if (said instanceof Error) throw said;
      return { json: said, model: 'claude-haiku-5-5', ...(usage === 'link' && unread && { unread }) };
    },
  };
  const names = new Map((await db.all<{ id: number; name: string }>('SELECT id, name FROM food')).map(({ id, name }) => [id, name]));
  return { db, tools, asked, names };
}
const refusal = async (answer: object | AiError, unread?: string) => readRecipe(PAGE, (await kitchen({ link: answer }, unread)).tools);

test('R13 une adresse se complète ; ce qui n’en est pas une se dit avant tout appel', () => {
  assert.equal(addressOf('  www.exemple.fr/riz '), 'https://www.exemple.fr/riz');
  assert.equal(addressOf('exemple.fr/riz?id=2'), 'https://exemple.fr/riz?id=2');
  assert.equal(addressOf('http://exemple.fr/riz'), 'http://exemple.fr/riz');
  assert.equal(addressOf('HTTPS://Exemple.fr/Riz'), 'https://exemple.fr/Riz');
  for (const wrong of ['', '  ', 'tarte aux pommes', 'tarte', '2,5', '12.5', 'https://', 'ftp://exemple.fr/riz', 'javascript:alert(1)', 'http://localhost/riz'])
    assert.equal(addressOf(wrong), null, wrong);
  // Une adresse e-mail collée par erreur ne part pas chez Claude.
  const mail = ['moi', 'exemple.fr'].join('@');
  assert.deepEqual([addressOf(mail), addressOf(`mailto:${mail}`)], [null, null]);
});

test('I22 au-delà de 250 caractères, l’adresse perd ce qui suit « ? » ; en deçà, elle le garde', () => {
  const long = `https://exemple.fr/riz?utm=${'a'.repeat(240)}#haut`;
  assert.equal(addressOf(long), 'https://exemple.fr/riz');
  assert.equal(addressOf('https://exemple.fr/riz?id=2#haut'), 'https://exemple.fr/riz?id=2#haut');
});

test('R13 I22 la page lue donne une recette à montrer : portions estimées, minutes, ce que la page écrit, grammes crus', async () => {
  const { tools, asked, names } = await kitchen({ link: LINK });
  const read = await readRecipe(PAGE, tools);
  assert.ok('recipe' in read);
  const { lines, ...recipe } = read.recipe;
  assert.deepEqual(recipe, { address: PAGE, title: 'Riz à l’ail', portions: 4, estimated: true, minutes: 25, photo: null });
  assert.deepEqual(lines.map((l) => [l.said, l.name, names.get(l.foodId!), l.quantity, l.unit_label]), [
    ['200 g', 'riz blanc', 'Riz blanc, cru', 200, 'g'],
    ['2 gousses', 'ail', 'Ail, cru', 10, 'g'],
  ]);
  assert.deepEqual(asked, [{ usage: 'link', text: PAGE }]); // l'adresse seule est partie, et rien d'incertain à départager
});

test('R13 une page sans durée laisse les minutes inconnues, et non zéro ; à virgule, elles s’arrondissent', async () => {
  const minutes = async (said: number) => {
    const read = await refusal({ ...LINK, minutes: said });
    return 'recipe' in read ? read.recipe.minutes : 'refusée';
  };
  assert.deepEqual([await minutes(0), await minutes(0.2), await minutes(32.4)], [null, null, 32]);
});

test('R10 le poids est cru : l’aliment cuit que la recherche préfère laisse place au cru ; donné cuit par la page, il reste', async () => {
  const foods = async (...ingredients: AiLink['ingredients']) => {
    const { tools, names } = await kitchen({ link: { ...LINK, ingredients } });
    const read = await readRecipe(PAGE, tools);
    return 'recipe' in read && read.recipe.lines.map(({ foodId }) => names.get(foodId!));
  };
  assert.deepEqual(await foods(part('riz blanc', 'inconnu', 200), part('riz blanc', 'cuit', 200)), ['Riz blanc, cru', 'Riz blanc, cuit']);
  assert.deepEqual(await foods(part('pois chiche', 'sec', 250), part('pois chiche', 'cuit', 250)), ['Pois chiche, sec', 'Pois chiche, cuit']); // absent de la table
  assert.deepEqual(await foods(part('jambon cuit', 'inconnu', 80)), ['Jambon cuit']); // la table le sait : il s'achète cuit
});

test('I7 les ingrédients incertains partent en un appel ; aucun candidat ne convient : « ? », à chercher', async () => {
  const ingredients = [part('farine de blé', 'inconnu', 120, '120 g'), part('ras el hanout', 'sec', 3), part('ail', 'cru', 5)];
  const { tools, asked, names } = await kitchen({ link: { ...LINK, ingredients }, choice: { choix: [{ ligne: 1, candidat: 2 }] } });
  const read = await readRecipe(PAGE, tools);
  assert.ok('recipe' in read);
  assert.deepEqual(asked.map(({ usage }) => usage), ['link', 'choice']);
  assert.match(asked[1]!.text, /^Ligne 1\. farine de blé/);
  assert.doesNotMatch(asked[1]!.text, /kcal|350/);
  assert.match(names.get(read.recipe.lines[0]!.foodId!)!, /^Farine de blé/);
  assert.equal(read.recipe.lines[1]!.foodId, null);
  const none = await kitchen({ link: { ...LINK, ingredients }, choice: { choix: [{ ligne: 1, candidat: 0 }] } });
  const again = await readRecipe(PAGE, none.tools);
  assert.ok('recipe' in again && again.recipe.lines[0]!.foodId === null);
});

test('I8 un poids nul prend le plus petit qui se voit ; une fiche à la pièce en compte une', async () => {
  const { tools, db } = await kitchen({ link: { ...LINK, ingredients: [part('ail', 'cru', 0), part('cube maison', 'inconnu', 10)] } });
  const cube = await createFood(db, { name: 'Cube maison', basis: 'piece', unit: null, kcal: 20, protein: null, carbs: null, fat: null, fiber: null, sugars: null, salt: null });
  const read = await readRecipe(PAGE, { ...tools, foods: (await foodItems(db)).map((item) => prepare(item)) });
  assert.ok('recipe' in read);
  assert.deepEqual(read.recipe.lines.map((l) => [l.quantity, l.unit_label, l.grams]), [[0.01, 'g', 0], [1, 'pièce', 10]]);
  assert.equal(read.recipe.lines[1]!.foodId, cube);
});

test('I22 chaque erreur de lecture a sa phrase, et « Réessayer » si un nouvel essai peut suffire', async () => {
  const silent = { text: 'La page ne répond pas.', again: true };
  assert.deepEqual(await refusal(NOTHING, 'url_not_allowed'), { text: 'Ce site ne se laisse pas lire.', again: false });
  for (const code of ['url_not_accessible', 'unavailable', 'too_many_requests']) assert.deepEqual(await refusal(NOTHING, code), silent, code);
  assert.deepEqual(await refusal(NOTHING), { text: 'Pas de recette sur cette page.', again: false });
  assert.deepEqual(await refusal({ ...NOTHING, message: 'Un article sur le riz.' }), { text: 'Un article sur le riz.', again: false });
  assert.deepEqual(await refusal({ ...NOTHING, statut: 'illisible' }), { text: 'Pas de recette sur cette page.', again: false });
});

test('I22 une page que l’outil n’a pas ouverte n’a pas de recette, même si Claude en propose une', async () => {
  assert.deepEqual(await refusal(LINK, 'url_not_accessible'), { text: 'La page ne répond pas.', again: true });
  assert.deepEqual(await refusal(LINK, 'unsupported_content_type'), { text: 'Pas de recette sur cette page.', again: false });
  // Une seconde lecture demandée pour rien : la première, elle, a eu lieu.
  assert.ok('recipe' in (await refusal(LINK, 'max_uses_exceeded')));
});

test('I3 règle 1 une réponse qui porte des calories est refusée, à chaque étage', async () => {
  const failed = { text: "L'analyse n'a pas abouti.", again: false };
  assert.deepEqual(await refusal({ ...LINK, kcal: 460 }), failed);
  assert.deepEqual(await refusal({ ...LINK, ingredients: [{ ...part('ail', 'cru', 5), calories: 6 }] }), failed);
});

test('I12 les refus de Claude se disent ; sans réseau ou débordé, un nouvel essai peut suffire', async () => {
  assert.deepEqual(await refusal(new AiError('offline')), { text: 'Pas de réseau.', again: true });
  assert.deepEqual(await refusal(new AiError('busy')), { text: 'Claude ne répond pas pour le moment. Réessaie plus tard.', again: true });
  assert.deepEqual(await refusal(new AiError('key_refused')), { text: 'Clé refusée.', again: false });
  await assert.rejects(readRecipe(PAGE, { ...(await kitchen({})).tools, ask: async () => { throw new TypeError('imprévu'); } }), TypeError);
});
