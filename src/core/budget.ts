import { LEISURE_MET } from './activities.ts';
import { addDays } from './day.ts';
import { round } from './numbers.ts';
import type { DayFact } from './progress.ts';
import { carbsFor } from './targets.ts';
import type { Target } from './types.ts';

/** Ce qu'une période fixe pour le budget d'un jour (table target_period). */
export interface BudgetPeriod extends Target {
  from_day: string;
  sport_mode: 'included' | 'daily';
  delta: number;
  rollover_cap: number;
}

/** `kcal` = `base` + `sport` + `report` (partie 11). */
export interface Budget extends Target {
  base: number;
  sport: number;
  report: number;
}

/** Calories d'une séance en plus de ce que ces heures auraient coûté en loisirs (S6). `bmr` : par jour. */
export function netKcal(bmr: number, minutes: number, met: number): number {
  return (bmr / 24) * (minutes / 60) * (met - LEISURE_MET);
}

/** Seul un jour noté en entier laisse un reste à reporter. */
const isComplete = (fact: DayFact | undefined): fact is DayFact =>
  !!fact && fact.entries > 0 && !fact.pending && !fact.kcal_unknown;

/**
 * Le budget de chaque jour demandé, sport et report compris (C20, C21) ; null sans aucune cible. `facts` remonte assez loin
 * pour que le report ait son point d'arrêt : un jour vide, en attente, incomplet, ou sans report. Un jour de sport sans
 * repas y figure avec `entries` à 0.
 */
export function budgets(
  days: readonly string[],
  facts: readonly DayFact[],
  periods: readonly BudgetPeriod[],
): Map<string, Budget | null> {
  const factOn = new Map(facts.map((fact) => [fact.day, fact]));
  const sorted = [...periods].sort((a, b) => (a.from_day < b.from_day ? -1 : 1));
  const known = new Map<string, Budget>();

  const budgetFrom = (day: string, period: BudgetPeriod): Budget => {
    const { kcal: base, protein, fat, sport_mode, delta, rollover_cap } = period;
    const sport = sport_mode === 'daily' ? round((1 + delta) * (factOn.get(day)?.net_kcal ?? 0)) : 0;
    const yesterday = addDays(day, -1);
    const eaten = factOn.get(yesterday);
    const before = known.get(yesterday);
    const report =
      rollover_cap && before && isComplete(eaten)
        ? Math.max(0, Math.min(rollover_cap, before.kcal - round(eaten.kcal)))
        : 0;
    const kcal = base + sport + report;
    return { base, sport, report, kcal, protein, carbs: carbsFor(kcal, protein, fat), fat }; // C5
  };

  return new Map(
    days.map((asked) => {
      const first = sorted[0];
      if (!first) return [asked, null];
      const periodOn = (day: string) => sorted.findLast(({ from_day }) => from_day <= day) ?? first;
      // Remonte jusqu'au jour qui arrête le report, puis redescend : une récursion irait trop profond après des années.
      const chain = [asked];
      for (let day = asked; periodOn(day).rollover_cap; ) {
        day = addDays(day, -1);
        if (known.has(day) || !isComplete(factOn.get(day))) break;
        chain.push(day);
      }
      for (const day of chain.reverse()) if (!known.has(day)) known.set(day, budgetFrom(day, periodOn(day)));
      return [asked, known.get(asked)!];
    }),
  );
}
