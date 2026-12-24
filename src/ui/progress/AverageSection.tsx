import type { Budget } from '../../core/budget.ts';
import { fmtGrams } from '../../core/format.ts';
import type { Averages } from '../../core/progress.ts';
import { MACROS, StatCard, StatRow } from '../kit/index.ts';
import { meanOf } from '../../core/trends.ts';

/** Les moyennes de macros des jours finis (S3), face à la cible moyenne de la même période. */
export function AverageSection({ average, budgets }: { average: Averages | null; budgets: readonly (Budget | null | undefined)[] }) {
  return (
    <section aria-label="Macros par jour, en moyenne">
      <StatRow>
        {MACROS.map(({ key, label }) => {
          const target = meanOf(budgets.map((budget) => budget?.[key]));
          return (
            <StatCard
              key={key}
              label={label}
              value={fmtGrams(average && average[key])}
              state={target === null ? 'en moyenne' : `cible ${fmtGrams(target)}`}
              ratio={target === null ? null : (average?.[key] ?? 0) / (target || 1)}
              tone={key}
              icon={key}
            />
          );
        })}
      </StatRow>
    </section>
  );
}
