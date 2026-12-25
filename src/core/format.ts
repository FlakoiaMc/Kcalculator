import { round, roundTo } from './numbers.ts';

/** « 1 961 », « 1,52 », « −120 » : au plus `maxDecimals` décimales, sans zéro de fin. */
export function fmt(x: number, maxDecimals = 0): string {
  const [whole = '', decimals] = String(roundTo(x, maxDecimals)).split('.');
  const grouped = whole.replace('-', '\u2212').replace(/\B(?=(\d{3})+$)/g, '\u202f');
  return decimals ? `${grouped},${decimals}` : grouped;
}

/** « +0,4 », « −1,2 », « 0 » : un écart se dit, il ne se juge pas. */
export const signed = (x: number, maxDecimals = 0): string => `${x > 0 ? '+' : ''}${fmt(x, maxDecimals)}`;

export function fmtKcal(x: number | null): string {
  return `${x === null ? '?' : fmt(x)}\u00a0kcal`;
}

export function fmtGrams(x: number | null, maxDecimals = 0): string {
  return `${x === null ? '?' : fmt(x, maxDecimals)}\u00a0g`;
}

/** Le pluriel commence à deux : « 1,5 gramme », « 2 grammes ». `x` est le nombre tel qu'il s'affiche. */
export function plural(x: number, word: string): string {
  return x < 2 ? word : `${word}s`;
}

/** Le grand chiffre de l'accueil (J11, J19). Sans cible, il dit toujours le mangé. */
export function headline(p: { budget: number | null; eaten: number; unknown: number; mode: 'remaining' | 'eaten' }): {
  prefix: 'au plus' | 'au moins' | '';
  number: string;
  suffix: string;
} {
  const eaten = round(p.eaten);
  const atLeast = p.unknown > 0 ? 'au moins' : '';
  const showsEaten = p.budget === null || p.mode === 'eaten';
  if (showsEaten && p.unknown > 0 && eaten === 0) return { prefix: '', number: '?', suffix: 'kcal mangées' }; // rien de connu encore
  if (p.budget === null || p.mode === 'eaten')
    return { prefix: atLeast, number: fmt(eaten), suffix: plural(eaten, 'kcal mangée') };
  const left = p.budget - eaten;
  // Budget dépassé : les calories inconnues ne peuvent qu'augmenter l'excès.
  if (left < 0) return { prefix: atLeast, number: fmt(-left), suffix: 'kcal de trop' };
  return { prefix: p.unknown > 0 ? 'au plus' : '', number: fmt(left), suffix: plural(left, 'kcal restante') };
}
