import { cursors, enough, proteinOrigins } from '../../core/diet.ts';
import { averages, type Span } from '../../core/progress.ts';
import { comparedDays } from '../../core/trends.ts';
import type { Db } from '../../db/db.ts';
import { dietOf, lastPlate } from '../../db/diet.ts';
import { budgetsOf } from '../../db/progress.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { AverageSection } from '../progress/AverageSection.tsx';
import { EatenChart } from '../progress/EatenChart.tsx';
import styles from '../progress/Progress.module.css';
import { spanDays } from '../progress/words.ts';
import { CursorsCard } from './CursorsCard.tsx';
import { OriginsCard } from './OriginsCard.tsx';
import { StyleCard } from './StyleCard.tsx';

async function readPlate(db: Db, span: Span, today: string) {
  const days = spanDays(span, today);
  const [diet, plate, budgets] = await Promise.all([dietOf(db, span, today), lastPlate(db, span, today), budgetsOf(db, days)]);
  return { ...diet, today, days, plate, budgets, average: averages(diet.facts, span, today) };
}

/**
 * « Assiette » (S16) : le style et ses repères, d'où viennent les protéines, trois curseurs ; puis les calories par jour face au budget
 * (S4, S15) et les macros en moyenne (S3). Une seule période pour tout.
 */
export function PlateView({ span, onSpan }: { span: Span; onSpan: (span: Span) => void }) {
  const now = useNav((state) => state.today);
  const read = useLive((db) => readPlate(db, span, now), [span, now]);
  if (!read) return null;
  const { today, days, facts, budgets, average, plate, now: period, before } = read;
  return (
    <div className={styles.group}>
      <StyleCard {...{ period, plate, today, onSpan }} />
      {enough(period).ok && (
        <>
          <OriginsCard parts={proteinOrigins(period)} />
          <CursorsCard list={cursors(period, before)} />
        </>
      )}
      <EatenChart {...{ days, facts, budgets, average, today }} before={averages(facts, period.span, days[0]!)} />
      <AverageSection average={average} budgets={comparedDays(days, facts).map((day) => budgets.get(day))} />
    </div>
  );
}
