/** Des plats de la bibliothèque face à leur fiche Ciqual, pour 100 g servis : une quantité mal lue ou un code faux s'y voit (R9). */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildRecipe, readMeals } from '../../src/recipes/library.ts';
import { readFoods } from './ciqual.ts';
import { loadTables } from './donnees.ts';
import { readLetters } from './mealdb.ts';

/** Ce que R9 demande. */
const NEAR = 0.25;
/** Ceux-là s'éloignent, et on sait pourquoi : l'écart admis arrête une nouvelle erreur, pas celle-ci. */
const FAR = 0.4;

const DISHES: readonly (readonly [id: string, code: string, gap: number])[] = [
  ['52844', '25081', NEAR], // lasagnes
  ['52908', '25018', NEAR], // ratatouille
  ['52843', '25159', NEAR], // tajine d'agneau
  ['52814', '25174', NEAR], // curry de poulet au lait de coco
  ['52911', '25903', NEAR], // soupe de légumes
  ['53151', '25242', NEAR], // paella
  ['52904', '25033', NEAR], // bœuf bourguignon
  ['52832', '25121', NEAR], // coq au vin
  ['52770', '25085', NEAR], // spaghetti bolognaise
  ['53014', '25404', NEAR], // pizza margherita
  ['52872', '22510', NEAR], // tortilla espagnole
  ['52850', '25138', NEAR], // couscous au poulet
  ['52847', '25098', NEAR], // cassoulet au porc
  ['52810', '25164', NEAR], // osso buco
  ['52919', '25056', NEAR], // gratin dauphinois
  ['53008', '25103', NEAR], // tomates farcies
  ['53386', '23490', NEAR], // tarte aux pommes
  ['52909', '23496', NEAR], // tarte Tatin
  ['52860', '23032', NEAR], // brownie
  ['52858', '23001', NEAR], // cheesecake
  ['52826', '25111', FAR], // chili : « beef » vaut du haché à 15 %, la recette demande un morceau à braiser
  ['53006', '25123', FAR], // moussaka : du yaourt, pas de béchamel ; c'est l'exemple de R10
  ['52823', '25188', FAR], // risotto : le bouillon que le riz a bu et celui qui s'évapore pèsent encore
  ['52982', '25135', FAR], // carbonara : la fiche, du commerce, a bien plus de sauce
];

// La bibliothèque reste dans .cache/ : elle n'est ni dans le dépôt, ni sur un autre PC. « z » arrive en dernier.
const folder = join(import.meta.dirname, '../../.cache/mealdb');
const skip = existsSync(join(folder, 'z.json')) ? false : 'la bibliothèque n’est pas sur ce PC : « npm run recettes » la télécharge';

test('R9 vingt plats à 25 % près de leur fiche Ciqual pour 100 g, et quatre plus loin dont on sait la raison', { skip }, () => {
  const [tables, foods] = [loadTables(), readFoods()];
  const meals = new Map(readLetters(folder).flatMap(readMeals).map((meal) => [meal.id, meal]));
  const wrong = DISHES.flatMap(([id, code, gap]) => {
    const [meal, dish] = [meals.get(id), foods.get(code)];
    const recipe = meal && buildRecipe(meal, tables, foods).recipe;
    if (!recipe || !dish?.kcal) return `${id} face à ${code} : l’un des deux manque`;
    const off = (100 * recipe.totals.kcal) / recipe.grams / dish.kcal - 1;
    return Math.abs(off) <= gap ? [] : `${id} ${recipe.title} : ${Math.round(100 * off)} % de « ${dish.name} »`;
  });
  assert.deepEqual(wrong, []);
  assert.equal(DISHES.filter(([, , gap]) => gap === NEAR).length, 20);
});
