import { readFileSync } from 'node:fs';
import type { Nutrient, Values } from '../core/types.ts';

/**
 * Des plats préparés tels qu'Open Food Facts les rend (v3.6), pour les essais : la moussaka de decomposer.cas.json, qui se décompose, et des
 * lasagnes aux vraies valeurs, dont une pâte n'a pas de fiche Ciqual. Tout le reste est inventé.
 */
interface Listed {
  nom: string;
  ciqual: string | null;
  estime: number;
  ecrit?: number;
  ingredients?: Listed[];
}
interface Pack {
  code: string;
  nom: string;
  etiquette: Values;
  ingredients: Listed[];
}

const { plats } = JSON.parse(readFileSync('doc/specs/v2/reference/decomposer.cas.json', 'utf8')) as { plats: Pack[] };

export const MOUSSAKA = '3302740044786';
export const LASAGNE = '3302740047534';

const lasagne: Pack = {
  ...{ code: LASAGNE, nom: 'Lasagnes à la bolognaise' },
  etiquette: { kcal: 133, protein: 6.7, carbs: 11, fat: 6.7, fiber: 0.9, sugars: 3.3, salt: 0.68 },
  ingredients: [
    { nom: 'Pulpe de tomates', ciqual: '20385', estime: 32, ecrit: 32 },
    { nom: 'pâtes précuites aux œufs', ciqual: null, estime: 21, ecrit: 21 },
    { nom: 'eau', ciqual: '18066', estime: 17 },
    { nom: 'viande de bœuf', ciqual: '6102', estime: 15, ecrit: 15 },
    { nom: 'oignons', ciqual: '20034', estime: 9 },
    { nom: 'emmental', ciqual: '12115', estime: 6 },
  ],
};

const OFF_NAMES: Record<Exclude<Nutrient, 'kcal'>, string> = {
  ...{ protein: 'proteins', carbs: 'carbohydrates', fat: 'fat', fiber: 'fiber', sugars: 'sugars', salt: 'salt' },
};

const listed = ({ nom, ciqual, estime, ecrit, ingredients }: Listed): object => ({
  ...{ id: `fr:${nom.toLowerCase().replaceAll(' ', '-')}`, text: nom, percent_estimate: estime, percent_min: 0, percent_max: 100 },
  ...(ciqual && { ciqual_food_code: ciqual }),
  ...(ecrit !== undefined && { percent: ecrit }),
  ...(ingredients && { ingredients: ingredients.map(listed) }),
});

/** Le champ `product` de la réponse. `more` : ce qu'un essai y change. */
export function offProduct(code: string, more: object = {}): object {
  const { nom, etiquette, ingredients } = [...plats, lasagne].find((dish) => dish.code === code)!;
  const nutrients: Record<string, object> = { 'energy-kcal': { value: etiquette.kcal, unit: 'kcal', source: 'packaging' } };
  for (const [key, name] of Object.entries(OFF_NAMES))
    if (etiquette[key as Nutrient] !== null) nutrients[name] = { value: etiquette[key as Nutrient], unit: 'g', source: 'packaging' };
  return {
    ...{ code, schema_version: 1004, product_name: nom, product_name_fr: nom, brands: 'Fleury Michon', quantity: '300 g' },
    ...{ product_quantity: '300', product_quantity_unit: 'g', serving_size: '1 plat (300 g)', serving_quantity: '300', serving_quantity_unit: 'g' },
    categories_tags: ['en:meals', 'en:prepared-meals', 'en:refrigerated-meals'],
    food_groups_tags: ['en:composite-foods', 'en:one-dish-meals'],
    image_front_small_url: `https://images.openfoodfacts.org/images/products/${code.replace(/^(...)(...)(...)/, '$1/$2/$3/')}/front_fr.1123.200.jpg`,
    nutrition: { aggregated_set: { per: '100g', preparation: 'as_sold', nutrients } },
    ingredients: ingredients.map(listed),
    ...more,
  };
}

export const offAnswer = (code: string, more?: object): object => ({
  ...{ status: 'success', code, errors: [], warnings: [], result: { id: 'product_found' } },
  product: offProduct(code, more),
});
