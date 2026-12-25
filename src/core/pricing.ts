import { addDays } from './day.ts';
import { roundTo } from './numbers.ts';

/**
 * Tarifs d'Anthropic lus le 25 décembre 2026, en dollars par million de jetons : entrée, sortie (I19).
 * Haiku change de prix au-delà de 100 000 jetons par demande : une photo et sa liste en font quelques milliers.
 */
const RATES: Readonly<Record<string, readonly [input: number, output: number]>> = {
  'claude-opus-5-6': [4, 20],
  'claude-sonnet-5-6': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};

/** En dollars ; null : modèle au tarif inconnu. L'API peut rendre le modèle suivi de sa date. */
export function priceOf(model: string, input: number, output: number): number | null {
  const rate = Object.entries(RATES).find(([name]) => model === name || (model.startsWith(name) && /^-\d{8}$/.test(model.slice(name.length))))?.[1];
  return rate ? (input * rate[0] + output * rate[1]) / 1_000_000 : null;
}

/** « 0,42 $ » ; moins d'un centime : « < 0,01 $ ». */
export function fmtUsd(usd: number | null): string {
  if (usd === null) return '?';
  if (usd === 0) return '0\u00a0$';
  if (usd < 0.01) return '<\u00a00,01\u00a0$';
  const [whole = '', cents] = roundTo(usd, 2).toFixed(2).split('.');
  return `${whole.replace(/\B(?=(\d{3})+$)/g, '\u202f')},${cents}\u00a0$`;
}

export interface Spending {
  calls: number;
  /** La somme des prix connus. */
  usd: number;
  /** Combien d'appels sont sans prix. */
  unknown: number;
}

export function usdText({ usd, unknown }: Spending): string {
  if (!unknown) return fmtUsd(usd);
  return usd < 0.01 ? '?' : `au moins ${fmtUsd(usd)}`;
}

export interface SpendingRow extends Spending {
  day: string;
  purpose: string;
}

export interface SpendingDay extends Spending {
  day: string;
  /** Le nombre d'appels de chaque usage. */
  byPurpose: Record<string, number>;
}

export const totalOf = (list: readonly Spending[]): Spending =>
  list.reduce((sum, { calls, usd, unknown }) => ({ calls: sum.calls + calls, usd: sum.usd + usd, unknown: sum.unknown + unknown }), { calls: 0, usd: 0, unknown: 0 });

/** Les `span` derniers jours, aujourd'hui compris, du plus ancien au plus récent. */
export function spendingDays(rows: readonly SpendingRow[], span: number, today: string): SpendingDay[] {
  return Array.from({ length: span }, (_, i) => {
    const day = addDays(today, i + 1 - span);
    const mine = rows.filter((row) => row.day === day);
    return { day, ...totalOf(mine), byPurpose: Object.fromEntries(mine.map(({ purpose, calls }) => [purpose, calls])) };
  });
}
