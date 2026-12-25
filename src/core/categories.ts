/** Les dix catégories d'un plat (R15), calculées depuis les lignes d'une part, jamais d'après le site. */
import { CATEGORIES, type Category, type Dish, type DishLine, type Seasons } from './dish.ts';
import type { Family } from './family.ts';
import { fold } from './search.ts';
import { inSeason } from './season.ts';
import { kcalOf } from './shares.ts';

export const CATEGORY_LABELS: Record<Category, string> = {
  protein: 'Protéiné',
  fiber: 'Riche en fibres',
  light: 'Léger',
  vegetarian: 'Végétarien',
  fish: 'Poisson',
  mediterranean: 'Méditerranéen',
  low_fodmap: 'Low FODMAP',
  in_season: 'De saison',
  quick: '15 min au plus',
  dessert: 'Dessert',
};

/** Pour ces familles-là, c'est le nom qui dit s'il y a de l'animal : bouillons, gélatine, graisses, sauces, guimauves. */
const VAGUE: readonly (Family | null)[] = ['other', 'other_fat', 'sweet', 'dish'];
const ANIMAL = new RegExp(
  `\\b(${[
    'viandes?|boeuf|veau|agneau|porc|poulet|volailles?|dinde|canard|oie|lard|saindoux|suif|gelatine?s?|guimauves?|marshmallows?',
    'poissons?|anchois|crevettes?|crustaces?|huitres?|nuoc|worcester\\w*',
    'meat|beef|veal|lamb|pork|chicken|turkey|duck|goose|suet|fish|seafood|anchov\\w+|shrimps?|prawns?|oysters?',
  ].join('|')})\\b`,
);
const BROTH = /\b(bouillons?|fonds?|fumets?|stocks?|broths?)\b/;
const PLANT = /\b(legumes?|vegetables?)\b/;

const named = (words: RegExp, { name, ingredient }: DishLine): boolean =>
  words.test(fold([name, ingredient?.name, ingredient?.base, ingredient?.key].join(' ')));

/** Ciqual range le bouillon reconstitué avec les soupes : ce n'est pas pour autant un plat dont on ignore les aliments. */
const familyOf = (line: DishLine): Family | null => (line.family === 'dish' && named(BROTH, line) ? 'other' : line.family);

/** Un bouillon qui ne se dit pas de légumes laisse un doute, comme un plat pas détaillé ou une famille inconnue. */
const meatless = (line: DishLine): boolean =>
  !VAGUE.includes(line.family) || (!named(ANIMAL, line) && (!named(BROTH, line) || named(PLANT, line)));

/** La somme, ou null si une ligne ne la dit pas (règle 3). */
const sum = (values: readonly (number | null)[]): number | null =>
  values.reduce<number | null>((all, one) => (all === null || one === null ? null : all + one), 0);

/** Au milliardième près : des lignes qui font 20 g s'additionnent parfois à 19,999999999999996. */
const reaches = (x: number, least: number): boolean => x >= least - 1e-9;

export interface CategoryContext {
  /** De 1 à 12. */
  month: number;
  seasons: Seasons;
  /** checkFodmap(…).ok. Faux pour une version adaptée, qui porte « Low FODMAP adaptée » (R17). */
  lowFodmap: boolean;
}

/** Les catégories d'un plat, dans l'ordre du tableau. Une valeur inconnue n'empêche que celles qui en dépendent. */
export function categoriesOf(dish: Dish, { month, seasons, lowFodmap }: CategoryContext): Category[] {
  const { lines, kind, minutes } = dish;
  if (!lines.length) return [];
  const families = lines.map(familyOf);
  const total = (key: 'kcal' | 'protein' | 'fiber') => sum(lines.map(({ amounts }) => amounts[key]));
  const weight = (...wanted: Family[]) =>
    sum(lines.flatMap(({ grams }, i) => (!wanted.length || wanted.includes(families[i]!) ? [grams] : [])));
  const known = (...unwanted: Family[]) => families.every((family) => family && family !== 'dish' && !unwanted.includes(family));

  const [kcal, protein, fiber, grams] = [total('kcal'), total('protein'), total('fiber'), weight()];
  const is: Record<Category, boolean> = {
    protein: kcal !== null && protein !== null && reaches(protein, 20) && reaches(kcalOf('protein', protein)!, 0.2 * kcal),
    fiber: kcal !== null && fiber !== null && reaches(fiber, 7.5) && reaches(fiber, 0.015 * kcal),
    light: kcal !== null && grams !== null && reaches(400, kcal) && reaches(1.25 * grams, kcal),
    vegetarian: known('fish', 'poultry', 'red_meat', 'cold_cuts') && lines.every(meatless),
    fish: reaches(weight('fish') ?? 0, 50),
    mediterranean:
      known('other_fat', 'red_meat', 'cold_cuts') && kind !== 'dessert' && reaches(weight('vegetable', 'legume', 'fruit') ?? 0, 75),
    low_fodmap: lowFodmap,
    in_season: inSeason(dish, month, seasons),
    quick: minutes !== null && minutes <= 15,
    dessert: kind === 'dessert',
  };
  return CATEGORIES.filter((category) => is[category]);
}
