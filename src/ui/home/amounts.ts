import { fmt, fmtGrams } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';

/** Choix de J11, gardé dans app_state 'display'. */
export type Mode = 'remaining' | 'eaten';

/** Un total et ce qu'il ignore (J19) : « 396 kcal », « au moins 396 kcal », « ? kcal » quand aucune ligne n'est connue. */
export function sumText(unit: (x: number | null) => string, total: number, unknown: number, lines: number): string {
  if (unknown === lines) return unit(null);
  return `${unknown ? 'au moins ' : ''}${unit(total)}`;
}

/** Une macro du jour. Sans cible, ce qui est mangé, comme le grand chiffre. */
export function macroText(p: { eaten: number; target: number | null; unknown: number; mode: Mode }): string {
  const eaten = round(p.eaten);
  const atLeast = p.unknown ? 'au moins ' : '';
  const nothingKnown = p.unknown > 0 && eaten === 0; // une photo en attente : ni zéro, ni « au moins 0 »
  if (p.target === null) return nothingKnown ? fmtGrams(null) : `${atLeast}${fmtGrams(eaten)}`;
  if (p.mode === 'eaten') return `${nothingKnown ? '?' : `${atLeast}${fmt(eaten)}`} / ${fmtGrams(p.target)}`;
  const left = p.target - eaten;
  if (left < 0) return `${atLeast}${fmtGrams(-left)} de trop`;
  return `${p.unknown ? 'au plus ' : ''}${fmtGrams(left)}`;
}
