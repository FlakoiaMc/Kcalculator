/**
 * Une petite bibliothèque à la place de TheMealDB (R8, D16). Les numéros sont les vrais, pour que data/recettes.csv leur donne titre,
 * portions, minutes et genre ; les quantités et les étapes sont inventées ici : aucun texte du site n'entre dans le dépôt.
 */
import type { Page } from '@playwright/test';

/** Ingrédient et quantité pour toute la recette, tels que TheMealDB les écrirait. */
const RECIPES: Record<string, Record<string, string>> = {
  // Quatre parts de 429 g et 463 kcal : l'exemple de R10.
  53006: {
    ...{ Beef: '500g', Aubergine: '1', 'Greek Yogurt': '150g', Egg: '1', Parmesan: '15g' },
    ...{ Tomatoes: '400g', 'Tomato Puree': '66g', Potatoes: '350g' },
  },
  53489: { Potatoes: '1kg', 'Minced Beef': '500g', Milk: '400ml', Eggs: '2', Onion: '1' },
  52959: { Salmon: '300g', Fennel: '1 medium', Tomatoes: '2', 'Olive Oil': '1 tbsp', Lemon: '1', Dill: '1 handful' },
  52960: { Salmon: '400g', Avocado: '2', Spinach: '200g', Cucumber: '1', 'Olive Oil': '2 tbsp', 'Garlic Clove': '1' },
  52841: { Tomatoes: '1.5kg', Carrots: '2', Onion: '1', 'Vegetable Stock': '1 litre', 'Olive Oil': '2 tbsp' },
  52908: {
    ...{ Aubergine: '2', Courgettes: '4', Tomatoes: '6', 'Red Pepper': '2', Onion: '1', 'Garlic Clove': '3' },
    ...{ 'Olive Oil': '5 tbsp', Basil: '1 handful' },
  },
  // Rien d'écarté : « Low FODMAP » telle quelle (R16), comme le saumon 52773.
  52915: { Eggs: '3', Butter: '10g', Chives: '1 tbsp' },
  // Une seule chose à changer, l'ail (R17) ; la moussaka de pommes de terre 53489, elle, en demande deux.
  53011: { Quinoa: '225g', 'Chicken Breast': '400g', Tomatoes: '1', Feta: '100g', 'Olive Oil': '3 tbsp', Lemon: '1', 'Garlic Clove': '1' },
  52893: { Apples: '4', Flour: '120g', Butter: '60g', Sugar: '60g' },
  52855: { Oats: '100g', Milk: '150ml', Eggs: '2', Banana: '1' },
  52815: { Lentils: '700g', Carrots: '2', Onion: '1', 'Garlic Clove': '3', 'Olive Oil': '2 tbsp' },
  53210: { Pumpkin: '1200g', 'Coconut Milk': '400ml', 'Vegetable Stock': '600ml' },
  53067: { 'Red Pepper': '4', Quinoa: '180g', 'Black Beans': '400g', Tomatoes: '2', Feta: '80g' },
  52852: { Tuna: '300g', Potatoes: '500g', Eggs: '4', Tomatoes: '4', 'Olive Oil': '3 tbsp' },
  53222: { Eggs: '4', Tomatoes: '4', 'Red Pepper': '1', Onion: '1', 'Garlic Clove': '1', 'Olive Oil': '1 tbsp' },
  52773: { Salmon: '450g', Rice: '200g', 'Olive Oil': '1 tbsp', Lemon: '1' },
};

/** Trois étapes en anglais, à traduire (R14). */
export const STEPS = ['Wash and cut everything.', 'Cook gently for twenty minutes.', 'Serve warm.'];

export const LIBRARY_SIZE = Object.keys(RECIPES).length;
export const photoOf = (id: string) => `https://www.themealdb.com/images/media/meals/essai${id}.jpg`;

function mealOf(id: string): Record<string, string | null> {
  const cells = Object.entries(RECIPES[id]!).flatMap(([name, measure], i) => [
    [`strIngredient${i + 1}`, name],
    [`strMeasure${i + 1}`, measure],
  ]);
  return {
    ...{ idMeal: id, strMeal: `Recipe ${id}`, strCategory: 'Miscellaneous', strArea: 'Unknown' },
    ...{ strInstructions: STEPS.join('\r\n'), strMealThumb: photoOf(id), strSource: `https://example.org/recipes/${id}` },
    ...Object.fromEntries(cells),
  };
}

/** Ce que répond TheMealDB pour une lettre : les recettes s'y partagent selon leur numéro, et la plupart des lettres sont vides. */
export function letterAnswer(letter: string): { meals: Record<string, string | null>[] | null } {
  const ids = Object.keys(RECIPES).filter((id) => 'abcdefghijklmnopqrstuvwxyz'[Number(id) % 26] === letter);
  return { meals: ids.length ? ids.map(mealOf) : null };
}

/** `on` : sert cette bibliothèque. Sinon, TheMealDB ne répond pas, comme sans réseau. */
export async function serveLibrary(page: Page, on: boolean): Promise<void> {
  await page.context().route('https://www.themealdb.com/api/**', (route) => {
    if (!on) return route.abort();
    const letter = new URL(route.request().url()).searchParams.get('f') ?? '';
    return route.fulfill({ json: letterAnswer(letter), headers: { 'access-control-allow-origin': '*' } });
  });
}
