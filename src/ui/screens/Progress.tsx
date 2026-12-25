import { useState } from 'react';
import { flushSync } from 'react-dom';
import { averages, streak, type Span } from '../../core/progress.ts';
import { comparedDays } from '../../core/trends.ts';
import { goalWeight, readBody } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { budgetsOf, dayFacts, weighings } from '../../db/progress.ts';
import { AddButton } from '../AddButton.tsx';
import { BadgesCard } from '../badges/BadgesCard.tsx';
import { BodyPhotosCard } from '../body/BodyPhotosCard.tsx';
import { Page } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { AverageSection } from '../progress/AverageSection.tsx';
import { BmiCard } from '../progress/BmiCard.tsx';
import { EatenChart } from '../progress/EatenChart.tsx';
import { StreakCard } from '../progress/StreakCard.tsx';
import { WeighForm } from '../progress/WeighForm.tsx';
import { WeightCard } from '../progress/WeightCard.tsx';
import { WeightSection } from '../progress/WeightSection.tsx';
import { spanDays } from '../progress/words.ts';
import styles from '../progress/Progress.module.css';

/** Avant toute entrée possible : la série et le total portent sur tout le journal (S5). */
const ALWAYS = '2000-01-01';

async function readProgress(db: Db, span: Span, today: string) {
  const days = spanDays(span, today);
  const [facts, budgets, weights, goal, body] = await Promise.all([
    dayFacts(db, ALWAYS, today),
    budgetsOf(db, days),
    weighings(db),
    goalWeight(db),
    readBody(db),
  ]);
  return { today, days, facts, budgets, weights, goal, height: body.height, average: averages(facts, span, today) };
}

/** Progrès (S1 à S5). Il informe, sans juger ni conseiller. */
export function Progress() {
  const now = useNav((state) => state.today);
  const [span, setSpan] = useState<Span>(7);
  const [weighing, setWeighing] = useState(false);
  const read = useLive((db) => readProgress(db, span, now), [span, now]);
  if (!read) return null;
  const { today, days, facts, budgets, weights, goal, height, average } = read;
  const noted = facts.map(({ day }) => day);
  const last = weights.at(-1)?.kg ?? null;
  return (
    <Page title="Progrès" floating={<AddButton />}>
      <div className={styles.group}>
        <div className={styles.pair}>
          <WeightCard list={weights} goal={goal} today={today} onWeigh={() => flushSync(() => setWeighing(true))} />
          <StreakCard {...streak(noted, today)} days={new Set(noted)} today={today} />
        </div>
        {weighing && <WeighForm label="Peser" day={today} kg={last} onDone={() => setWeighing(false)} />}
        <WeightSection list={weights} goal={goal} today={today} />
      </div>
      <div className={styles.group}>
        <EatenChart {...{ span, days, facts, budgets, average, today }} onSpan={setSpan} />
        <AverageSection average={average} budgets={comparedDays(days, facts).map((day) => budgets.get(day))} />
      </div>
      <BadgesCard />
      <BodyPhotosCard />
      <BmiCard kg={last} height={height} />
    </Page>
  );
}
