import type { Budget } from '../../core/budget.ts';
import { fmt, fmtGrams } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import { GUIDES } from '../../core/guides.ts';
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

/** Une macro du jour, en morceaux pour sa carte : mêmes nombres que macroText. */
export interface Figure {
  prefix?: string;
  value: string;
  goal?: string;
  state: string;
}

export function macroFigure(p: Parameters<typeof macroText>[0] & { feminine: boolean }): Figure {
  const eaten = round(p.eaten);
  const agreed = (word: string) => `${word}${p.feminine ? 'es' : 's'}`;
  const nothingKnown = p.unknown > 0 && eaten === 0;
  const atLeast = p.unknown > 0 && !nothingKnown && { prefix: 'au moins' };
  if (p.target === null || p.mode === 'eaten')
    return {
      ...atLeast,
      // « 18 / 192 g » : l'unité vient avec la cible.
      value: nothingKnown ? (p.target === null ? fmtGrams(null) : '?') : p.target === null ? fmtGrams(eaten) : fmt(eaten),
      ...(p.target !== null && { goal: `/ ${fmtGrams(p.target)}` }),
      state: agreed('mangé'),
    };
  const left = p.target - eaten;
  if (left < 0) return { ...atLeast, value: fmtGrams(-left), state: 'de trop' };
  return { ...(p.unknown > 0 && { prefix: 'au plus' }), value: fmtGrams(left), state: agreed('restant') };
}

/** Fibres, sucres ou sel mangés, face au repère d'un adulte (J23). `unknown` sur `lines` : ce que le total ignore (J19). */
export function guideFigure(key: keyof typeof GUIDES, eaten: number, unknown: number, lines: number): Figure & { ratio: number | null } {
  const { grams, limit } = GUIDES[key];
  const nothingKnown = unknown > 0 && unknown === lines; // jamais zéro (règle 3)
  return {
    ...(unknown > 0 && !nothingKnown && { prefix: 'au moins' }),
    value: fmtGrams(nothingKnown ? null : eaten, key === 'salt' ? 1 : 0),
    state: limit ? `${grams}\u00a0g au plus` : `viser ${grams}\u00a0g`,
    ratio: nothingKnown ? null : eaten / grams,
  };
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

/** Ce qu'une séance fait au budget de son jour (C20), à côté de ses calories brûlées. null : sans cible, pas de budget. */
export function workoutEffect(netKcal: number, target: Pick<TargetPeriod, 'sport_mode' | 'delta'> | null): string | null {
  if (!target) return null;
  if (target.sport_mode === 'included') return 'déjà comptée';
  return `+${fmt((1 + target.delta) * netKcal)}\u00a0au budget`;
}
