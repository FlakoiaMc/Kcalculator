import { useState } from 'react';
import type { Budget } from '../../core/budget.ts';
import { dayLong, dayTitle } from '../../core/day.ts';
import { fmtKcal } from '../../core/format.ts';
import type { DayFact } from '../../core/progress.ts';
import { Card } from '../kit/index.ts';
import { Chart, Legend, yOf } from './Chart.tsx';
import { kcalScale } from './scale.ts';
import { eatenOf, eatenText, isPartial, shortDay } from './words.ts';
import styles from './Progress.module.css';

interface EatenChartProps {
  days: readonly string[];
  facts: ReadonlyMap<string, DayFact>;
  budgets: ReadonlyMap<string, Budget | null>;
  today: string;
}

/** Mangé contre budget, jour par jour (S4). Au-dessus ou en dessous, la même couleur : le trait suffit. */
export function EatenChart({ days, facts, budgets, today }: EatenChartProps) {
  const [picked, pick] = useState<string>();
  const shown = picked && days.includes(picked) ? picked : days.at(-1)!;
  const budgetOf = (day: string) => budgets.get(day)?.kcal ?? null;
  const scale = kcalScale(days.flatMap((day) => [eatenOf(facts.get(day)), budgetOf(day)]));
  const slot = 100 / days.length;
  // À 90 jours, une barre n'a que trois pixels : elle prend presque toute sa place.
  const width = slot * (days.length > 30 ? 0.7 : 0.55);
  const partial = days.some((day) => facts.has(day) && isPartial(facts.get(day)!));
  const budgeted = days.some((day) => budgetOf(day) !== null);
  const budget = budgetOf(shown);
  return (
    <Card>
      <p className={styles.reading} aria-hidden="true">
        {dayTitle(shown, today)}
        {' : '}
        <strong>{eatenText(facts.get(shown))}</strong>
        {budget !== null && `, budget ${fmtKcal(budget)}`}
      </p>
      <Chart
        scale={scale}
        ends={[shortDay(days[0]!, today), shortDay(days.at(-1)!, today)]}
        onPoint={(x) => pick(days[Math.min(Math.floor(x * days.length), days.length - 1)])}
        table={{
          caption: 'Mangé et budget, jour par jour',
          head: ['Jour', 'Mangé', 'Budget'],
          rows: days.map((day) => [
            dayLong(day, today),
            eatenText(facts.get(day)),
            budgetOf(day) === null ? 'sans cible' : fmtKcal(budgetOf(day)),
          ]),
        }}
      >
        <rect className={styles.picked} x={`${days.indexOf(shown) * slot}%`} width={`${slot}%`} height="100%" />
        {days.map((day, i) => {
          const eaten = eatenOf(facts.get(day));
          return (
            !!eaten && (
              // Elle dépasse sous le dessin, qui la coupe : seul le haut est arrondi.
              <rect
                key={day}
                className={isPartial(facts.get(day)!) ? styles.partial : styles.eaten}
                x={`${i * slot + (slot - width) / 2}%`}
                y={`${yOf(eaten, scale)}%`}
                width={`${width}%`}
                height="110%"
                rx={days.length > 30 ? 1 : 4}
              />
            )
          );
        })}
        {days.map((day, i) => {
          const kcal = budgetOf(day);
          if (kcal === null) return null;
          const y = `${yOf(kcal, scale)}%`;
          return <line key={day} className={styles.budget} x1={`${i * slot}%`} x2={`${(i + 1) * slot}%`} y1={y} y2={y} />;
        })}
      </Chart>
      <Legend
        items={[
          { mark: 'eaten', text: 'Mangé' },
          ...(partial ? [{ mark: 'partial', text: 'Mangé, incomplet' } as const] : []),
          ...(budgeted ? [{ mark: 'budget', text: 'Budget' } as const] : []),
        ]}
      />
    </Card>
  );
}
