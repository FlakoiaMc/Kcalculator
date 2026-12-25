import type { Page } from '@playwright/test';

/** Une moussaka qui se décompose et des lasagnes qui non, telles qu'Open Food Facts les rend : `simulateOff(page, { [MOUSSAKA]: offProduct(MOUSSAKA) })`. */
export { LASAGNE, MOUSSAKA, offProduct } from '../src/off/dishes.fixture.ts';

const nutrient = (value: number, unit = 'g') => ({ value, unit });
const headers = { 'access-control-allow-origin': '*' };

/**
 * Open Food Facts simulé : ces produits existent, les autres non. Un nom suffit à un produit ordinaire ; un objet est le champ `product` de la
 * réponse. `offline` : rien ne répond ; une fonction le dit à chaque appel. Rend les codes demandés.
 */
export async function simulateOff(page: Page, products: Record<string, string | object> = {}, offline: boolean | (() => boolean) = false): Promise<string[]> {
  const asked: string[] = [];
  await page.route('https://world.openfoodfacts.org/**', async (route) => {
    const code = new URL(route.request().url()).pathname.match(/(\d+)(\.json)?$/)?.[1] ?? '';
    asked.push(code);
    if (typeof offline === 'function' ? offline() : offline) return route.abort();
    const name = products[code];
    if (!name) return route.fulfill({ status: 404, headers, json: { status: 'failure', code, errors: [] } });
    if (typeof name === 'object') return route.fulfill({ headers, json: { status: 'success', code, product: name } });
    const nutrients = {
      ...{ 'energy-kcal': nutrient(57, 'kcal'), proteins: nutrient(10), carbohydrates: nutrient(4), fat: nutrient(0.1) },
    };
    const product = {
      ...{ code, product_name_fr: name, brands: 'Marque test' },
      ...{ serving_quantity: 150, serving_quantity_unit: 'g', serving_size: '150 g' },
      nutrition: { aggregated_set: { per: '100g', preparation: 'as_sold', nutrients } },
    };
    await route.fulfill({ headers, json: { status: 'success', code, product } });
  });
  return asked;
}
