import type { Page } from '@playwright/test';

const nutrient = (value: number, unit = 'g') => ({ value, unit });
const headers = { 'access-control-allow-origin': '*' };

/** Open Food Facts simulé : ces produits existent, les autres non. `offline` : rien ne répond. Rend les codes demandés. */
export async function simulateOff(page: Page, products: Record<string, string> = {}, offline = false): Promise<string[]> {
  const asked: string[] = [];
  await page.route('https://world.openfoodfacts.org/**', async (route) => {
    const code = new URL(route.request().url()).pathname.match(/(\d+)(\.json)?$/)?.[1] ?? '';
    asked.push(code);
    if (offline) return route.abort();
    const name = products[code];
    if (!name) return route.fulfill({ status: 404, headers, json: { status: 'failure', code, errors: [] } });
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
