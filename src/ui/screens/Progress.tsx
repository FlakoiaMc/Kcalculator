import { useState } from 'react';
import { flushSync } from 'react-dom';
import { averages, type Span } from '../../core/progress.ts';
import { addDays } from '../../core/day.ts';
import { comparedDays, goalShare } from '../../core/trends.ts';
import { goalWeight, readBody } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { budgetsOf, dayFacts, weighings } from '../../db/progress.ts';
import { AddButton } from '../AddButton.tsx';
import { Page } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { AverageSection } from '../progress/AverageSection.tsx';
import { BmiCard } from '../progress/BmiCard.tsx';
import { EatenChart } from '../progress/EatenChart.tsx';
import { WeighForm } from '../progress/WeighForm.tsx';
import { WeightCard } from '../progress/WeightCard.tsx';
import { WeightSection } from '../progress/WeightSection.tsx';
import { spanDays } from '../progress/words.ts';
import styles from '../progress/Progress.module.css';

async function readProgress(db: Db, span: Span, today: string) {
  const days = spanDays(span, today);
  const [facts, budgets, weights, goal, body] = await Promise.all([
    dayFacts(db, addDays(days[0]!, -span), today), // avec la période d'avant, à qui la moyenne se compare
    budgetsOf(db, days),
    weighings(db),
    goalWeight(db),
    readBody(db),
  ]);
  return { today, days, facts, budgets, weights, goal, height: body.height, average: averages(facts, span, today) };
}

/** Progrès (S1 à S4). Il informe, sans juger ni conseiller. */
export function Progress() {
  const now = useNav((state) => state.today);
  const [span, setSpan] = useState<Span>(7);
  const [weighing, setWeighing] = useState(false);
  const read = useLive((db) => readProgress(db, span, now), [span, now]);
  if (!read) return null;
  const { today, days, facts, budgets, weights, goal, height, average } = read;
  const last = weights.at(-1)?.kg ?? null;
  const share = last !== null && goal !== null ? goalShare(weights[0]!.kg, last, goal) : null;
  return (
    <Page title="Progrès" floating={<AddButton />}>
      <div className={styles.group}>
        <div className={styles.pair}>
          <WeightCard last={weights.at(-1)} share={share} goal={goal} today={today} onWeigh={() => flushSync(() => setWeighing(true))} />
          <BmiCard kg={last} height={height} />
        </div>
        {weighing && <WeighForm label="Peser" day={today} kg={last} onDone={() => setWeighing(false)} />}
        <WeightSection list={weights} share={share} goal={goal} today={today} />
      </div>
      <div className={styles.group}>
        <EatenChart {...{ span, days, facts, budgets, average, today }} onSpan={setSpan} />
        <AverageSection average={average} budgets={comparedDays(days, facts).map((day) => budgets.get(day))} />
      </div>
    </Page>
  );
}
