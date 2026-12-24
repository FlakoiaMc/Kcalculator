import type { Budget } from '../../core/budget.ts';
import { fmt, fmtGrams, fmtKcal } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import type { Totals } from '../../core/types.ts';
import type { TargetPeriod } from '../../db/targets.ts';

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

const MINOR = [
  { key: 'fiber', label: 'Fibres', decimals: 0 },
  { key: 'sugars', label: 'Sucres', decimals: 0 },
  { key: 'salt', label: 'Sel', decimals: 1 },
] as const;
type Minor = (typeof MINOR)[number]['key'];

/** « Fibres 12 g · Sucres 48 g · Sel 4,2 g » (J23). Un repas en attente vaut une ligne inconnue (J19). */
export function minorText(total: Pick<Totals, Minor | `${Minor}_unknown`>, lines: number, pending = 0): string {
  return MINOR.map(({ key, label, decimals }) => {
    const grams = (x: number | null) => fmtGrams(x, decimals);
    return `${label} ${sumText(grams, total[key], total[`${key}_unknown`] + pending, lines + pending)}`;
  }).join(' · ');
}

/** « 1 961 + 510 sport + 200 report − 633 » : chaque morceau seulement s'il existe, et jamais coupé en fin de ligne. */
export function additionText({ base, sport, report }: Pick<Budget, 'base' | 'sport' | 'report'>, eaten: number): string {
  return [
    fmt(base),
    sport > 0 && `+\u00a0${fmt(sport)}\u00a0sport`,
    report > 0 && `+\u00a0${fmt(report)}\u00a0report`,
    `−\u00a0${fmt(eaten)}`,
  ].filter(Boolean).join(' ');
}

/** Ce qu'une séance ajoute au budget de son jour (C20). `target` : la cible de ce jour-là. */
export function workoutText(netKcal: number, target: Pick<TargetPeriod, 'sport_mode' | 'delta'> | null): string {
  if (target?.sport_mode === 'included') return 'déjà comptée';
  return fmtKcal((1 + (target?.delta ?? 0)) * netKcal);
}
