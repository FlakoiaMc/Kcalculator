import { estimate, type SportMode, type Week } from '../../core/estimate.ts';
import type { Trace } from '../../db/setups.ts';

/** Le niveau d'activité de la semaine type. Il ne dépend pas du corps : celui-ci est quelconque. */
export function napOf(week: Week, sportMode: SportMode): number {
  const body = { sex: 'male', birth: '1990-01-01', height: 175, body_fat: null, formula: 'mifflin' } as const;
  return estimate({ body, kg: 70, today: '2026-01-01', week, goal: 'maintenance', proteinPerKg: 1.8, fatPerKg: 1.1, sportMode }).nap;
}

/** Le setup a été estimé avec l'autre réglage : ses calories comptent le sport deux fois, ou plus du tout (C20). */
export function outdated(estimated: Pick<Trace, 'nap'> | null, mode: SportMode, week: Week): boolean {
  if (!estimated) return false;
  const matches = (other: SportMode) => Math.abs(napOf(week, other) - estimated.nap) < 1e-9;
  return !matches(mode) && matches(mode === 'daily' ? 'included' : 'daily');
}
