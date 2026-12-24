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
  if (p.target === null) return `${atLeast}${fmtGrams(eaten)}`;
  if (p.mode === 'eaten') return `${atLeast}${fmt(eaten)} / ${fmtGrams(p.target)}`;
  const left = p.target - eaten;
  if (left < 0) return `${atLeast}${fmtGrams(-left)} de trop`;
  return `${p.unknown ? 'au plus ' : ''}${fmtGrams(left)}`;
}
