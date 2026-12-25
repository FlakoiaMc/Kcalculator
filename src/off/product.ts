import { z } from 'zod';
import { readIngredients, type PackIngredient } from '../core/decompose.ts';
import { fmt } from '../core/format.ts';
import { parseDecimal } from '../core/numbers.ts';
import { type Family, familyOfProduct } from '../core/family.ts';
import { calm } from '../core/productName.ts';
import { check, type Measured } from '../core/quality.ts';
import { NUTRIENTS, type Basis, type FoodUnit, type Nutrient, type Values } from '../core/types.ts';

/** Un produit d'Open Food Facts, prêt à ranger dans `food`. */
export interface Product extends Values {
  code: string;
  name: string;
  brand: string | null;
  basis: Exclude<Basis, 'piece'>;
  units: Omit<FoodUnit, 'position'>[];
  quality_note: string | null;
  /** S17 */
  family: Family | null;
  /** L'adresse de sa photo de face, 200 px (A19). */
  image_url: string | null;
  /** Rangé dans « plats préparés » : il se décompose peut-être (P13). */
  is_dish: 0 | 1;
  /** Sa liste, lue en ligne. Absente : il vient du pack, qui ne l'a pas. */
  ingredients?: readonly PackIngredient[];
}

/** Le rayon des plats préparés, chez Open Food Facts (P13). */
export const MEALS = 'en:meals';

// Un champ abîmé vaut un champ absent : il ne fait pas perdre les autres.
const text = z.string().optional().catch(undefined);
const tags = z.array(z.string()).catch([]);
/** Texte ou nombre. Une valeur négative n'en est pas une. */
const amount = z
  .union([z.number(), z.string().transform(parseDecimal)])
  .transform((x) => (x !== null && x >= 0 ? x : null))
  .nullish()
  .catch(null);
const nutrient = z.object({ value: amount, unit: text, source: text }).optional().catch(undefined);
const nutrientSet = z.object({
  per: text,
  per_quantity: amount,
  per_unit: text,
  preparation: text,
  source: text,
  nutrients: z.record(z.string(), nutrient).catch({}),
});
type NutrientSet = z.infer<typeof nutrientSet>;

const answer = z.object({
  status: z.enum(['success', 'success_with_warnings', 'success_with_errors', 'failure']),
  product: z
    .object({
      product_name: text,
      product_name_fr: text,
      brands: z.union([z.string(), z.array(z.string())]).optional().catch(undefined),
      product_quantity: amount,
      product_quantity_unit: text,
      serving_size: text,
      serving_quantity: amount,
      serving_quantity_unit: text,
      categories_tags: tags,
      food_groups_tags: tags,
      image_front_small_url: text,
      ingredients: z.unknown().optional(),
      nutrition: z
        .object({
          aggregated_set: nutrientSet.optional().catch(undefined),
          input_sets: z.array(nutrientSet.optional().catch(undefined)).catch([]),
        })
        .optional()
        .catch(undefined),
    })
    .optional(),
});
type OffProduct = NonNullable<z.infer<typeof answer>['product']>;

const KEYS: Record<Exclude<Nutrient, 'kcal'>, string> = {
  protein: 'proteins',
  carbs: 'carbohydrates',
  fat: 'fat',
  fiber: 'fiber',
  sugars: 'sugars',
  salt: 'salt',
};
const KCAL = ['energy-kcal', 'energy_kcal'];
const KJ = ['energy-kj', 'energy_kj'];
const KJ_PER_KCAL = 4.184;
const SMALLEST_SERVING = 5;
const ESTIMATE = 'estimate';

/** Lit une réponse v3.6 (partie 9, tableau des pièges). null : produit inconnu, ou sans calories ni macros. */
export function readProduct(json: unknown, code: string): Product | null {
  const { status, product } = answer.parse(json);
  if (status === 'failure' || !product) return null;
  const set = chooseSet(product.nutrition);
  if (!set) return null;
  const { values, estimated, extra } = readValues(set);
  if ([values.kcal, values.protein, values.carbs, values.fat].every((x) => x === null)) return null;
  const notes = [...check({ ...values, ...extra }), ...(estimated ? ['valeur estimée'] : [])];
  const name = calm(product.product_name_fr?.trim() || product.product_name?.trim() || `Produit ${code}`);
  const image = product.image_front_small_url;
  return {
    code,
    name,
    brand: readBrand(product.brands),
    basis: basisOf(set),
    ...values,
    units: readUnits(product),
    quality_note: notes.join(', ') || null,
    family: familyOfProduct(product.food_groups_tags, name),
    image_url: image?.startsWith('https://') ? image : null,
    is_dish: product.categories_tags.includes(MEALS) ? 1 : 0,
    ingredients: readIngredients(product.ingredients),
  };
}

/** La première marque, sans le préfixe de langue de la recherche : « xx:Siggi's ». */
export function readBrand(brands: string | readonly string[] | null | undefined): string | null {
  const [first = ''] = typeof brands === 'string' ? brands.split(',') : (brands ?? []);
  return first.trim().replace(/^[a-z]{2}:/, '').trim() || null;
}

const isPer100 = (set: NutrientSet) => set.per === '100g' || set.per === '100ml';
const basisOf = (set: NutrientSet): Product['basis'] => (set.per === '100ml' || (!isPer100(set) && set.per_unit === 'ml') ? 'ml' : 'g');

/** Le jeu calculé par Open Food Facts, sinon un jeu d'origine du produit tel que vendu, pour 100 avant par portion. */
function chooseSet(nutrition: OffProduct['nutrition']): NutrientSet | undefined {
  const { aggregated_set: aggregated, input_sets = [] } = nutrition ?? {};
  if (aggregated && isPer100(aggregated) && aggregated.preparation !== 'prepared') return aggregated;
  const sold = input_sets.filter((set) => set?.preparation === 'as_sold' && set.source !== ESTIMATE);
  return sold.find((set) => set && isPer100(set)) ?? sold.find(isServing);
}

const isServing = (set: NutrientSet | undefined) =>
  set?.per === 'serving' && (set.per_quantity ?? 0) >= SMALLEST_SERVING && (set.per_unit === 'g' || set.per_unit === 'ml');

function readValues(set: NutrientSet): { values: Values; estimated: boolean; extra: Measured } {
  const { nutrients } = set;
  const to100 = isPer100(set) ? 1 : 100 / set.per_quantity!;
  let estimated = false;
  const pick = (keys: readonly string[], factors: Record<string, number>): number | null => {
    for (const key of keys) {
      const { value, unit = '', source } = nutrients[key] ?? {};
      const factor = factors[unit];
      if (value == null || factor === undefined) continue;
      if (source === ESTIMATE) estimated = true;
      return value * factor * to100;
    }
    return null;
  };
  /** Ce qui sert seulement au contrôle : une estimation y accuserait à tort une fiche juste. */
  const printed = (key: string, factors: Record<string, number>) =>
    nutrients[key]?.source === ESTIMATE ? null : pick([key], factors);

  const grams = { g: 1, mg: 1 / 1000 };
  const values = { kcal: pick(KCAL, { kcal: 1 }) ?? pick(KJ, { kJ: 1 / KJ_PER_KCAL }) } as Values;
  for (const n of NUTRIENTS) if (n !== 'kcal') values[n] = pick([KEYS[n]], grams);
  const extra = {
    kj: printed('energy-kj', { kJ: 1 }),
    saturated: printed('saturated-fat', grams),
    polyols: printed('polyols', grams),
    // 1 % vol fait 0,789 g pour 100 ml, quelle que soit la portion.
    alcohol: printed('alcohol', { '% vol': 0.789 / to100, ...grams }),
  };
  return { values, estimated, extra };
}

/** « part (30 g) », puis « paquet (500 g) » (P4). */
function readUnits(p: OffProduct): Product['units'] {
  const written = p.serving_size?.match(/(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i);
  const serving = p.serving_quantity
    ? unit('part', p.serving_quantity, p.serving_quantity_unit)
    : unit('part', written ? parseDecimal(written[1]!) : null, written?.[2]!.toLowerCase());
  return [serving, unit('paquet', p.product_quantity, p.product_quantity_unit)].filter((u) => u !== null);
}

function unit(name: string, quantity: number | null | undefined, measure: string | undefined) {
  if (!quantity || (measure !== 'g' && measure !== 'ml')) return null;
  return { label: `${name} (${fmt(quantity, 1)} ${measure})`, kind: 'autre', amount: quantity, origin: 'package' } as const;
}
