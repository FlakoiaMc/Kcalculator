/** Ce que disent les puces des filtres, la feuille Filtres et la carte d'une version low FODMAP. */
import { CATEGORY_LABELS } from '../../../core/categories.ts';
import { fmt, fmtKcal, plural } from '../../../core/format.ts';
import type { blocking, FilterKey, Filters, RecipeCard } from '../../../core/recipeSearch.ts';
import { fold } from '../../../core/search.ts';

export const FITS = "Tient dans ce qu'il me reste";
export const FEASIBLE = 'Faisable avec mon frigo';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export const recipesText = (count: number): string => `${fmt(count)} ${plural(count, 'recette')}`;

/** Un filtre allumé, seul sur sa puce : « 40 min au plus », « 920 kcal au plus », « Plat, soupe, salade… ». `remaining` : calories du jour. */
export function chipText(key: FilterKey, { minutes, kinds }: Filters, remaining: number | null): string {
  if (key === 'minutes') return `${minutes} min au plus`;
  if (key === 'fits') return remaining === null ? FITS : `${fmtKcal(Math.max(0, remaining))} au plus`;
  if (key === 'feasible') return FEASIBLE;
  if (key === 'kinds') return capital(kinds.slice(0, 3).join(', ')) + (kinds.length > 3 ? '…' : '');
  return CATEGORY_LABELS[key];
}

/** Ce qu'on gagne à enlever le filtre qui bloque : « Sans “15 min” : 8 recettes » (R20). */
export const withoutText = ({ filter, count }: NonNullable<ReturnType<typeof blocking>>, filters: Filters, remaining: number | null): string =>
  `Sans “${chipText(filter, filters, remaining).replace(/ au plus$/, '')}”\u00a0: ${recipesText(count)}`;

/** Le nom d'un aliment dans une phrase : sans majuscule, ni ce qui le précise après une virgule. */
const said = (name: string) => small(name.split(',')[0]!);
/** « Lait » et « Lait sans lactose » : le même aliment, sans ce qui gêne. Son nouveau nom suffit. */
const isSame = (from: string, to: string) => / sans /.test(to) && fold(from).split(/[ ,]/)[0] === fold(to).split(' ')[0];

/** Ce que change la version low FODMAP (R17) : « Sans ail ni oignon ; sirop d'érable au lieu de miel ; lait sans lactose ». */
export function changesText(changes: RecipeCard['changes']): string {
  const removed = changes.flatMap(({ from, to }) => (to === null ? [said(from)] : []));
  const swapped = changes.flatMap(({ from, to }) => {
    if (to === null) return [];
    const of = /^[aeiou]/.test(fold(from)) ? "d'" : 'de ';
    return [isSame(from, to) ? said(to) : `${said(to)} au lieu ${of}${said(from)}`];
  });
  return capital([...(removed.length ? [`sans ${removed.join(' ni ')}`] : []), ...swapped].join('\u00a0; '));
}
