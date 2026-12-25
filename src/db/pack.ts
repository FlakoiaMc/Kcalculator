import { fmt } from '../core/format.ts';
import { packAddress } from '../core/picture.ts';
import { calm } from '../core/productName.ts';
import { prepare, search, type Hit } from '../core/search.ts';
import { NUTRIENTS, type Searchable, type Values } from '../core/types.ts';
import type { Product } from '../off/product.ts';
import type { Db } from './db.ts';

/** Un produit du pack, tel que la recherche le montre. `label` : « nom, marque ». */
export interface PackItem extends Searchable {
  code: string;
  name: string;
  brand: string | null;
  basis: 'g' | 'ml';
  kcal: number | null;
  units: Product['units'];
  image_url: string | null;
  is_dish: 0 | 1;
}

interface Sizes {
  basis: 'g' | 'ml';
  serving: number | null;
  content: number | null;
}
/** `image` : la fin de l'adresse (P10). */
interface Look {
  image: string | null;
  dish: 0 | 1;
}
type PackRow = Values & Pick<Product, 'code' | 'name' | 'brand' | 'family'> & Sizes & Look;

const lookOf = (code: string, { image, dish }: Look) => ({ image_url: image && packAddress(code, image), is_dish: dish });

/** Les mêmes noms qu'en ligne (P4) : un produit relu garde ses mesures. */
function unitsOf({ basis, serving, content }: Sizes): Product['units'] {
  const unit = (name: string, amount: number | null): Product['units'] =>
    amount ? [{ label: `${name} (${fmt(amount, 1)} ${basis})`, kind: 'autre', amount, origin: 'package' }] : [];
  return [...unit('part', serving), ...unit('paquet', content)];
}

/** Lit un produit du pack par son code normalisé (P11). */
export async function productByCode(pack: Db, code: string): Promise<Product | null> {
  const row = await pack.get<PackRow>(
    `SELECT code, name, brand, basis, ${NUTRIENTS.join(', ')}, serving, content, image, dish, family FROM product WHERE code = ?`,
    [code],
  );
  if (!row) return null;
  const { serving, content, image, dish, ...product } = row;
  return { ...product, name: calm(row.name), ...lookOf(code, row), units: unitsOf(row), quality_note: null };
}

/** Les mots que core/search.ts n'exige pas : les demander ici écarterait de bons produits. */
const LINKS = new Set('de du des d la le les l au aux a en et ou un une par ex etc'.split(' '));
const STATES = new Set('cru crue cuit cuite'.split(' '));
const CANDIDATES = 200;
/** Une phrase entière ferait déborder l'expression FTS5 ; le tri, lui, regarde tous les mots. */
const WORDS = 12;

/** Les expressions FTS5 à essayer, de la plus stricte à la plus large. */
function expressions(query: string): string[] {
  const { words } = prepare({ label: query, group: null, subgroup: null });
  // Lettres et chiffres simples seulement : FTS5 couperait le reste autrement que la recherche.
  const roots = [...new Set(words.map((word) => word.root))].filter((root) => /^[\da-z]+$/.test(root));
  const useful = roots.filter((root) => !LINKS.has(root));
  const asked = (useful.length ? useful : roots).slice(0, WORDS);
  if (!asked.length) return [];
  const named = asked.filter((root) => !STATES.has(root));
  const all = (list: string[], end = '') => list.map((root) => `"${root}"${end}`).join(' AND ');
  const some = named.length ? named : asked;
  return [all(asked), all(asked, '*'), all(some, '*'), some.map((root) => `"${root}"`).join(' OR ')];
}

/** Présélection FTS5 sur les racines, les plus scannés d'abord, puis tri A8 (P12). */
export async function searchPack(pack: Db, query: string, limit = 20): Promise<Hit<PackItem>[]> {
  const found = new Map<string, PackItem>();
  for (const [step, expression] of expressions(query).entries()) {
    // Passé l'état et le début de mot, on n'élargit que si presque rien ne répond, comme la recherche.
    if (found.size >= (step < 2 ? CANDIDATES : 3)) break;
    const rows = await pack.all<Omit<PackItem, 'units' | 'image_url' | 'is_dish'> & Sizes & Look>(
      `SELECT code, name, brand, basis, kcal, serving, content, image, dish,
              name || COALESCE(', ' || brand, '') AS label, NULL AS "group", NULL AS subgroup
       FROM product_search JOIN product ON product.id = product_search.rowid
       WHERE product_search MATCH ? ORDER BY product_search.rowid LIMIT ?`,
      [expression, CANDIDATES],
    );
    for (const { serving, content, image, dish, ...item } of rows)
      if (found.size < CANDIDATES)
        found.set(item.code, { ...item, name: calm(item.name), ...lookOf(item.code, { image, dish }), units: unitsOf({ basis: item.basis, serving, content }) });
  }
  return search(query, [...found.values()].map(prepare), limit);
}
