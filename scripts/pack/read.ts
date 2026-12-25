/** Lit l'export d'Open Food Facts en flux et garde les produits français les plus scannés (P10, partie 9). */
import { isStoreCode, normalizeBarcode } from '../../src/core/barcode.ts';
import { type Family, familyOfProduct } from '../../src/core/family.ts';
import { roundTo } from '../../src/core/numbers.ts';
import { packAddress } from '../../src/core/picture.ts';
import { check } from '../../src/core/quality.ts';
import { NUTRIENTS, type Nutrient, type Values } from '../../src/core/types.ts';
import { MEALS, readBrand } from '../../src/off/product.ts';

export interface PackProduct extends Values {
  code: string;
  name: string;
  brand: string | null;
  basis: 'g' | 'ml';
  /** Portion et contenu de l'emballage, dans l'unité de `basis`. */
  serving: number | null;
  content: number | null;
  /** La fin de l'adresse de sa photo de face : « front_fr.1123 » ; packAddress refait le reste (A19). */
  image: string | null;
  /** Rangé dans « plats préparés » : il se décompose peut-être (P13). */
  dish: 0 | 1;
  /** S17 */
  family: Family | null;
  scans: number;
}

const NUTRIENT_COLUMNS: Record<Nutrient, string> = {
  kcal: 'energy-kcal_100g', protein: 'proteins_100g', carbs: 'carbohydrates_100g', fat: 'fat_100g',
  fiber: 'fiber_100g', sugars: 'sugars_100g', salt: 'salt_100g',
};
const COLUMNS = [
  'code', 'product_name', 'brands', 'quantity', 'product_quantity', 'serving_size', 'serving_quantity', 'categories_tags',
  'food_groups_tags', 'image_small_url', 'countries_tags', 'unique_scans_n', 'energy-kj_100g', 'saturated-fat_100g', 'polyols_100g',
  'alcohol_100g',
  ...Object.values(NUTRIENT_COLUMNS),
];
const COUNTRY = 'en:france';
const REQUIRED = ['kcal', 'protein', 'carbs', 'fat'] as const;

type Cell = (column: string) => string;
type Refusal = 'incomplete' | 'unreadable' | 'storeOrBadCode' | 'anomalies';

/**
 * Les `limit` produits les plus scannés ; à égalité, dans l'ordre des codes : le même export donne la même liste.
 * Le découpage se fait sur « \n » seul : readline coupe aussi sur U+2028, qui se trouve dans des noms.
 */
export async function readExport(input: AsyncIterable<Uint8Array>, limit: number) {
  const counts = { lines: 0, french: 0, malformed: 0, incomplete: 0, unreadable: 0, storeOrBadCode: 0, anomalies: 0, duplicates: 0 };
  let best = new Map<string, PackProduct>();
  let columns: Map<string, number> | undefined;
  let width = 0;

  const readLine = (line: string) => {
    if (!columns) {
      const names = line.trimEnd().split('\t');
      width = names.length;
      columns = new Map(names.map((name, i) => [name, i]));
      const missing = COLUMNS.filter((name) => !columns!.has(name));
      if (missing.length) throw new Error(`colonnes absentes de l'export : ${missing.join(', ')}`);
      return;
    }
    if (line === '') return;
    counts.lines++;
    // Quatre lignes sur cinq s'arrêtent ici, avant d'être découpées.
    if (!line.includes(COUNTRY)) return;
    const cells = line.split('\t');
    if (cells.length !== width) {
      counts.malformed++;
      return;
    }
    const cell: Cell = (name) => cells[columns!.get(name)!]!.trim();
    if (!cell('countries_tags').split(',').includes(COUNTRY)) return;
    counts.french++;
    const product = readProduct(cell);
    if (typeof product === 'string') {
      counts[product]++;
      return;
    }
    const known = best.get(product.code);
    if (known) counts.duplicates++;
    if (!known || product.scans > known.scans) best.set(product.code, product);
    if (best.size > 4 * limit) best = new Map(top(best, limit).map((kept) => [kept.code, kept]));
  };

  const decoder = new TextDecoder();
  let rest = '';
  for await (const chunk of input) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop()!;
    for (const line of lines) readLine(line);
  }
  readLine(rest + decoder.decode());
  return { products: top(best, limit), counts };
}

const top = (products: ReadonlyMap<string, PackProduct>, limit: number) =>
  [...products.values()].sort((a, b) => b.scans - a.scans || (a.code < b.code ? -1 : 1)).slice(0, limit);

function readProduct(cell: Cell): PackProduct | Refusal {
  const exact = {} as Values;
  for (const nutrient of NUTRIENTS) exact[nutrient] = number(cell(NUTRIENT_COLUMNS[nutrient]));
  const name = clean(cell('product_name'));
  if (name === '' || REQUIRED.some((nutrient) => exact[nutrient] === null)) return 'incomplete';
  if (!/\p{Script=Latin}/u.test(name)) return 'unreadable';
  const code = normalizeBarcode(cell('code'));
  if (!code || isStoreCode(code)) return 'storeOrBadCode';

  const values = {} as Values;
  for (const nutrient of NUTRIENTS) values[nutrient] = exact[nutrient] === null ? null : roundTo(exact[nutrient], 2);
  const alcohol = number(cell('alcohol_100g'));
  const extra = {
    kj: number(cell('energy-kj_100g')),
    saturated: number(cell('saturated-fat_100g')),
    polyols: number(cell('polyols_100g')),
    // 1 % vol fait 0,789 g pour 100 ml, comme dans src/off/product.ts.
    alcohol: alcohol === null ? null : alcohol * 0.789,
  };
  if (check({ ...exact, ...extra }).length || check({ ...values, ...extra }).length) return 'anomalies';

  const contentUnit = unitIn(cell('quantity'));
  const servingUnit = unitIn(cell('serving_size'));
  const basis = contentUnit ?? servingUnit ?? (isDrink(cell('categories_tags').split(',')) ? 'ml' : 'g');
  return {
    code,
    name,
    brand: readBrand(clean(cell('brands'))),
    basis,
    ...values,
    serving: servingUnit === basis ? amount(cell('serving_quantity')) : null,
    content: contentUnit === basis ? amount(cell('product_quantity')) : null,
    image: imageOf(cell('image_small_url'), code),
    dish: cell('categories_tags').split(',').includes(MEALS) ? 1 : 0,
    family: familyOfProduct(cell('food_groups_tags').split(','), name),
    scans: number(cell('unique_scans_n')) ?? 0,
  };
}

/** Null si l'adresse n'est pas rangée comme les autres : on ne saurait pas la refaire. */
function imageOf(url: string, code: string): string | null {
  const ending = url.match(/\/([a-z]+_[a-z]{2}\.\d+)\.200\.jpg$/)?.[1];
  return ending && packAddress(code, ending) === url ? ending : null;
}

/** Cellule vide ou illisible : valeur inconnue, jamais zéro. */
function number(text: string): number | null {
  const value = text === '' ? NaN : Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Une quantité que l'appli accepterait à la saisie (J12) ; « 125000 » est une faute de frappe. */
function amount(text: string): number | null {
  const value = number(text);
  return value !== null && value >= 1 && value <= 5000 ? roundTo(value, 2) : null;
}

/** La première unité écrite après un nombre : « 6 x 33 cl » se compte en ml. */
function unitIn(text: string): 'g' | 'ml' | null {
  const [, unit] = text.match(/\d\s*(?:(kg|gr?s?|gram(?:me)?s?)|[mcd]?l|lit(?:er|re)s?)(?!\p{L})/iu) ?? [null, null];
  if (unit === null) return null;
  return unit ? 'g' : 'ml';
}

/** Café moulu, thé, cacao et sirops en poudre sont rangés dans les boissons, mais se vendent et se mesurent au poids. */
const DRY = new Set(['en:beverage-preparations', 'en:coffees', 'en:cocoa-and-its-products', 'en:dried-products', 'en:dehydrated-beverages']);
const isDrink = (categories: readonly string[]) => categories.includes('en:beverages') && !categories.some((name) => DRY.has(name));

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

const decode = (text: string) =>
  text.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]+));/gi, (whole, decimal, hex, name) =>
    name ? (ENTITIES[name.toLowerCase()] ?? whole) : String.fromCodePoint(decimal ? Number(decimal) : parseInt(hex, 16)),
  );

function clean(text: string): string {
  // Deux fois : « Pik&amp;amp;croq » a été encodé deux fois.
  return decode(decode(text))
    .normalize('NFC')
    .replace(/[\p{Cf}\uFFFD]/gu, '')
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim();
}
