/** Ce que la fiche d'une recette montre, en mots et en nombres (R11, R16, R17). Tout est pur : une part, tel quel ou en version low FODMAP. */
import type { Category, DishLine } from '../../core/dish.ts';
import type { FodmapChange, FodmapCheck, FodmapLine } from '../../core/fodmap.ts';
import { fmt, fmtGrams, fmtKcal } from '../../core/format.ts';
import { fmtQuantity } from '../../core/measure.ts';
import { roundTo } from '../../core/numbers.ts';
import { NUTRIENTS, type Section, type Totals } from '../../core/types.ts';
import type { ShelfDish } from '../library.ts';

export interface Shown {
  lines: readonly DishLine[];
  totals: Totals;
  categories: readonly Category[];
  check: FodmapCheck | null;
  /** C'est la version low FODMAP. */
  adapted: boolean;
  /** Ce qui y change, dans l'ordre de la recette ; rien, dans l'originale. */
  changes: readonly FodmapChange[];
}

function totalsOf(lines: readonly DishLine[]): Totals {
  const total = {} as Totals;
  for (const n of NUTRIENTS) {
    total[n] = lines.reduce((sum, { amounts }) => sum + (amounts[n] ?? 0), 0);
    total[`${n}_unknown`] = lines.filter(({ amounts }) => amounts[n] === null).length;
  }
  return total;
}

export function shownOf(dish: ShelfDish, adapted: boolean): Shown {
  const version = adapted && dish.adapted;
  if (!version) return { lines: dish.lines, totals: dish.totals, categories: dish.categories, check: dish.check, adapted: false, changes: [] };
  const { dish: { lines }, check, changes } = version.version;
  return { lines, totals: totalsOf(lines), categories: version.categories, check, adapted: true, changes };
}

/** Une rangée des ingrédients. `before` : l'ancien nom, barré ; `name` null : rien à la place (R17). `raw` : grammes crus d'une part. */
export interface IngredientRow {
  /** Pour son image. */
  key: string | null;
  before?: string;
  name: string | null;
  raw: number | null;
}

/** Ce qui change d'abord, comme sur la maquette, puis le reste dans l'ordre de la recette. */
export function rowsOf(dish: ShelfDish, { lines, adapted, changes }: Shown): IngredientRow[] {
  const rowOf = ({ name, ingredient, raw }: DishLine): IngredientRow => ({ key: ingredient?.key ?? null, name, raw });
  if (!adapted) return lines.map(rowOf);
  const changed = changes.map(({ from, to, raw }) => ({
    ...{ key: dish.lines.find(({ name }) => name === from)?.ingredient?.key ?? null, before: from, name: to, raw },
  }));
  return [...changed, ...lines.filter((line) => dish.lines.includes(line)).map(rowOf)];
}

/** Le poids à peser pour tant de portions. Un centième de gramme est le plus petit qui se voie (J12). */
export const cookText = (raw: number | null, portions: number): string =>
  raw === null ? fmtGrams(null) : fmtQuantity({ quantity: Math.max(raw * portions, 0.01), unit_label: 'g', unit_amount: 1 }, 'g');

/** Les portions qu'on cuisine : une de plus ou de moins, d'une à cinquante (J3). null : le bouton est grisé. */
export function nextPortions(portions: number, direction: 1 | -1): number | null {
  const next = direction === 1 ? Math.floor(portions) + 1 : Math.ceil(portions) - 1;
  return next >= 1 && next <= 50 ? next : null;
}

// --------------------------------------------------------------- Low FODMAP

/** Au-dessus de son plafond : autant de décimales qu'il en faut pour que ça se voie. */
const overText = (served: number, cap: number): string =>
  `${fmtGrams(served, [0, 1, 2].find((decimals) => roundTo(served, decimals) > cap) ?? 2)}, plus de ${fmt(cap)}`;

/** Pourquoi un ingrédient est refusé, ou quoi lire avant de l'acheter ; vide : il passe. */
export function reasonText({ reason, served, cap }: FodmapLine): string {
  if (reason === 'over') return overText(served!, cap!);
  return { excluded: 'écarté', unlisted: 'pas dans la liste', weightless: 'poids inconnu', label: "vérifie l'emballage", listed: '', capped: '' }[reason];
}

export function labelsText(labels: readonly string[]): string {
  const names = labels.length > 1 ? `${labels.slice(0, -1).join(', ')} et ${labels.at(-1)}` : labels[0];
  return names ? `Vérifie : ${names} sans ail ni oignon` : '';
}

/** « Ail, cru », dit Ciqual dans une des miennes : « ail » suffit. */
const small = (name: string) => name[0]!.toLowerCase() + name.split(',')[0]!.slice(1);

/** « À changer : ail, retiré ; miel, sirop d'érable. » : les étapes, elles, sont celles de la recette d'origine (R17). */
export const changesText = (changes: readonly FodmapChange[]): string =>
  `À changer : ${changes.map(({ from, to }) => `${small(from)}, ${to === null ? agreed('retiré', from) : small(to)}`).join(' ; ')}.`;

// ------------------------------------------------------------------ Annonces

export const AT: Record<Section, string> = { breakfast: 'au matin', lunch: 'à midi', dinner: 'au soir' };

/** Les noms de plats en -e ou en -a qui sont masculins, et ceux en -s ou en -x qui sont singuliers. */
const MASCULINE = /^(\p{L}+age|mélange|\p{L}*cake|cookie|brownie|tajine|porridge|crumble|trifle|fudge|crabe|légume|poivre|kedgeree|brie|baba|baklava|tapioca)$/u;
const SINGULAR = /^(couscous|houmous|bigos|maïs|souris|jus|anchois)$/;

/** « Moussaka ajoutée », « Poulet au sésame ajouté », « Crêpes ajoutées » : l'accord se lit sur le premier mot. */
function agreed(participle: string, name: string): string {
  const word = name.toLowerCase().match(/\p{L}+/u)?.[0] ?? '';
  const plural = /[sx]$/.test(word) && !SINGULAR.test(word);
  const one = plural ? word.slice(0, -1) : word;
  const feminine = /(e|a|tion)$/.test(one) && !MASCULINE.test(one);
  return `${participle}${feminine ? 'e' : ''}${plural ? 's' : ''}`;
}

export const addedText = (title: string, section: Section): string => `${title} ${agreed('ajouté', title)} ${AT[section]}`;

/** Ce qu'il restera du jour, une fois la recette notée. `unknown` : une valeur manque, ce nombre est un plafond (J19). */
export interface Left {
  kcal: number;
  unknown: boolean;
}

/** « Il te restera », « 297 kcal » : la phrase, puis le nombre, en gras. */
export function leftText({ kcal, unknown }: Left): [lead: string, amount: string] {
  if (kcal < 0) return [unknown ? 'au moins ' : '', `${fmt(-kcal)} de trop`];
  return [`Il te restera ${unknown ? 'au plus ' : ''}`, fmtKcal(kcal)];
}

/** « marmiton.org ». */
export function siteOf(address: string): string {
  try {
    return new URL(address).hostname.replace(/^www\./, '');
  } catch {
    return address;
  }
}
