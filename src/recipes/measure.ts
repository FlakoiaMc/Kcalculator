/**
 * Lit les quantités de TheMealDB, écrites à la main et en anglais : « 1 1/2 cups », « 400g tin », « Juice of 1 » (R9).
 * Ce qui ne se lit pas rend null : la recette ne s'affiche pas, plutôt que d'afficher des calories fausses.
 */
import type { Ingredient } from '../core/dish.ts';

const list = (text: string) => new Set(text.trim().split(/\s+/));

const WEIGHTS: Record<string, number> = { g: 1, kg: 1000, oz: 28, lb: 454 };
/** En ml. Une pinte et un quart se comptent en tasses, comme le reste. */
const VOLUMES: Record<string, number> = {
  ml: 1, cl: 10, dl: 100, l: 1000, drop: 0.05, tsp: 5, tbsp: 15, fl: 30, cup: 240, pint: 480, qt: 960,
};
/** En grammes. Un trait vaut une pincée. */
const SMALL: Record<string, number> = { pinch: 0.5, dash: 0.5 };
/** « Au goût », et ce qui se pose à la fin sans se compter : 1 g. Dans « 1 red, to serve », c'est le nombre qui compte. */
const TASTE = list('taste required serve garnish sprinkling dusting topping top glaze brushing greasing');
/** Un mot qui n'est pas une pièce de l'aliment : sans son poids dans `mesures`, la quantité ne se lit pas. */
const NAMED = list(`tin jar bottle bag pack box tub pot carton tube bunch handful bulb head stick slice strip sprig stalk leaf pod
  knob cube scoop shot part splash drizzle sheet loaf wedge floret rasher yolk cm inch thumb juice zest frying vide`);
/** Les autres écritures du même mot, fautes du site comprises. */
const SAME: Record<string, string> = {
  gram: 'g', gramme: 'g', gr: 'g', kilo: 'kg', kilogram: 'kg', ounce: 'oz', pound: 'lb',
  milliliter: 'ml', millilitre: 'ml', liter: 'l', litre: 'l', quart: 'qt',
  teaspoon: 'tsp', tablespoon: 'tbsp', tb: 'tbsp', tbl: 'tbsp', tblsp: 'tbsp',
  can: 'tin', packet: 'pack', package: 'pack', handfull: 'handful', leave: 'leaf', loave: 'loaf', yolke: 'yolk', fry: 'frying',
  sprinking: 'sprinkling', spinkling: 'sprinkling',
};
const NUMBERS: Record<string, string> = { one: '1', two: '2', half: '1/2', '3rd': '1/3' };

/** Le mot tel que le code et `mesures` l'écrivent : « Cans » et « tin » n'en font qu'un. */
export function measureWord(word: string): string {
  const one = word.toLowerCase().replace(/(?<=ch|sh)es$|(?<!s)s$/, '');
  return SAME[one] ?? one;
}

const N = String.raw`(\d+(?:\.\d+)?)`;
const UNIT = String.raw`(?:g|kg|oz|ounces?|lbs?|pounds?|ml|l)\b`;
const MIXED = /(\d+)(?:\s*-\s*|\s+and\s+|\s+)(\d+)\/(\d+)/g;
const FRACTION = /(\d+)\/(\d+)/g;
const OF_SIZE = /(\d)\s*[-–]\s*(\d+)-(?=[a-z])/g;
const RANGE = new RegExp(String.raw`${N}\s*(?:[-–]|to)\s*${N}`, 'g');
const TIMES = new RegExp(String.raw`${N}\s*x\s*${N}`, 'g');
const PACKS = new RegExp(String.raw`${N}\s+${N}(?=\s*${UNIT})`, 'g');
const WEIGHT = new RegExp(String.raw`${N}\s*-?\s*(kg|kilo(?:gram)?s?|g|gr|gram(?:me)?s?|oz|ounces?|lbs?|pounds?)\b`);

/** Tout nombre en chiffres, et un seul par quantité : fractions, fourchettes et paquets sont déjà calculés. */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/(\d)(?=[¼-¾⅐-⅞])/g, '$1 ')
    .normalize('NFKC')
    .replaceAll('⁄', '/')
    // Ce qui suit dit comment couper, pas combien : « 1 cut into 1/2-inch cubes ».
    .replace(/\b(?:cut|into|pounded|dissolved)\b.*$/s, '')
    .replace(/\b(?:one|two|half|3rd)\b/g, (word) => NUMBERS[word]!)
    .replace(MIXED, (_, whole, a, b) => String(Number(whole) + a / b))
    .replace(FRACTION, (_, a, b) => String(a / b))
    // « 1 – 14-ounce can » : une boîte de 14 onces, pas de 1 à 14.
    .replace(OF_SIZE, '$1 x $2 ')
    .replace(RANGE, (_, low, high) => String((Number(low) + Number(high)) / 2))
    .replace(TIMES, (_, times, size) => String(times * size))
    .replace(PACKS, (_, times, size) => String(times * size));
}

interface Reading {
  count: number;
  /** Le mot qui dit la mesure ; null : on compte des pièces. */
  unit: string | null;
  words: readonly string[];
}

function read(text: string): Reading {
  const plain = normalize(text);
  const weight = plain.match(WEIGHT);
  if (weight) return { count: Number(weight[1]), unit: measureWord(weight[2]!), words: [] };

  const words = (plain.match(/\p{L}+/gu) ?? []).map(measureWord);
  const number = plain.match(/\d+(?:\.\d+)?/)?.[0];
  // Ce que l'aliment boit de sa friture ne dépend pas de l'huile versée.
  if (words.includes('frying')) return { count: 1, unit: 'frying', words };
  const unit =
    words.find((word) => word in VOLUMES || word in SMALL || NAMED.has(word)) ??
    (number ? null : words.length ? words.find((word) => TASTE.has(word)) : 'vide') ??
    null;
  return { count: number ? Number(number) : 1, unit, words };
}

/** Ce que pèse une mesure de cet aliment. Celle de sa ligne passe devant la mesure commune. */
function weightOf({ unit, words }: Reading, { measures, ml, piece }: Ingredient): number | null {
  if (unit === null) {
    const named = words.find((word) => word in measures);
    return named ? measures[named]! : piece;
  }
  // « Zest and juice of 1 » : les deux comptent.
  if (words.includes('juice') && words.includes('zest') && measures.juice && measures.zest) return measures.juice + measures.zest;
  if (unit in WEIGHTS) return WEIGHTS[unit]!;
  if (unit in measures) return measures[unit]!;
  if (unit in VOLUMES) return ml === null ? null : VOLUMES[unit]! * ml;
  return SMALL[unit] ?? (TASTE.has(unit) ? 1 : null);
}

/** Les grammes d'une quantité de cet aliment, pour toute la recette ; null : elle ne se lit pas. */
export function gramsOf(text: string, ingredient: Ingredient): number | null {
  const reading = read(text);
  const each = weightOf(reading, ingredient);
  return each === null ? null : reading.count * each;
}

/** Ce qu'il manque à la ligne de l'aliment pour lire cette quantité : « ml », « piece » ou une mesure, « bunch= » ; null : rien. */
export function missingFor(text: string, ingredient: Ingredient): string | null {
  const reading = read(text);
  if (weightOf(reading, ingredient) !== null) return null;
  const { unit } = reading;
  return unit === null ? 'piece' : unit in VOLUMES ? 'ml' : `${unit}=`;
}
