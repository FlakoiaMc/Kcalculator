import type { Budget } from '../../core/budget.ts';
import { fmt, fmtGrams } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import { GUIDES } from '../../core/guides.ts';

/** Choix de J11, gardé dans app_state 'display'. */
export type Mode = 'remaining' | 'eaten';

/** Un total et ce qu'il ignore (J19) : « 396 kcal », « au moins 396 kcal », « ? kcal » quand aucune ligne n'est connue. */
export function sumText(unit: (x: number | null) => string, total: number, unknown: number, lines: number): string {
  if (unknown === lines) return unit(null);
  return `${unknown ? 'au moins ' : ''}${unit(total)}`;
}

/** Un nombre du jour, en morceaux pour sa carte. */
export interface Figure {
  prefix?: string;
  value: string;
  goal?: string;
  state: string;
}

interface MacroOfDay {
  eaten: number;
  target: number | null;
  unknown: number;
  mode: Mode;
  feminine: boolean;
}

/** Une macro du jour. Sans cible, ce qui est mangé, comme le grand chiffre (J11, J19). */
export function macroFigure(p: MacroOfDay): Figure {
  const eaten = round(p.eaten);
  const agreed = (word: string) => `${word}${p.feminine ? 'es' : 's'}`;
  const nothingKnown = p.unknown > 0 && eaten === 0; // une photo en attente : ni zéro, ni « au moins 0 »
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

/** La même macro, en quelques lettres, dans le bandeau réduit : « 123 g », « + 75 g » de trop, « au plus 36 g » (J33, J19). */
export function bandMacro({ eaten, target, unknown, mode }: Omit<MacroOfDay, 'feminine'>): string {
  const grams = round(eaten);
  if (target === null || mode === 'eaten')
    return unknown > 0 && grams === 0 ? fmtGrams(null) : `${unknown > 0 ? 'au moins ' : ''}${fmtGrams(grams)}`;
  const left = target - grams;
  if (left < 0) return `${unknown > 0 ? 'au moins ' : ''}+\u00a0${fmtGrams(-left)}`;
  return `${unknown > 0 ? 'au plus ' : ''}${fmtGrams(left)}`;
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

/** « 1 961 + 200 report − 633 » : le report seulement s'il existe, et aucun morceau coupé en fin de ligne. */
export function additionText({ base, report }: Pick<Budget, 'base' | 'report'>, eaten: number): string {
  return [
    fmt(base),
    report > 0 && `+\u00a0${fmt(report)}\u00a0report`,
    `−\u00a0${fmt(eaten)}`,
  ].filter(Boolean).join(' ');
}
