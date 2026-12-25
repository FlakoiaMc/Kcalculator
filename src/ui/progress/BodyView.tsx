import { useState } from 'react';
import { goalShare, readings, type Measure } from '../../core/trends.ts';
import { bodyGoal, readBody } from '../../db/body.ts';
import type { Db } from '../../db/db.ts';
import { weighings } from '../../db/progress.ts';
import { Segments } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { BmiCard } from './BmiCard.tsx';
import { BOTH, opensOn } from './body/measure.ts';
import styles from './Progress.module.css';
import { WeightCard } from './WeightCard.tsx';
import { WeightSection } from './WeightSection.tsx';

async function readAll(db: Db) {
  const [weights, goal, body] = await Promise.all([weighings(db), bodyGoal(db), readBody(db)]);
  return { weights, goal, height: body.height };
}

/** « Corps » (S16) : le poids ou la masse grasse, son chemin, sa courbe et ses variations (S2, S14, S25), et l'IMC situé (S24). */
export function BodyView() {
  const today = useNav((state) => state.today);
  const read = useLive(readAll, []);
  const [picked, pick] = useState<Measure>();
  if (!read) return null;
  const { weights, goal, height } = read;
  const measure = picked ?? opensOn(goal);
  const list = readings(weights, measure);
  const aimed = goal.measure === measure ? goal[measure] : null;
  const share = list.length && aimed !== null ? goalShare(list[0]!.value, list.at(-1)!.value, aimed) : null;
  return (
    <div className={styles.group}>
      <Segments label="Mesure" options={BOTH} value={measure} onChange={pick} />
      <div className={styles.pair}>
        <WeightCard {...{ measure, weights, share, goal, today }} last={list.at(-1)} />
        <BmiCard kg={weights.at(-1)?.kg ?? null} height={height} />
      </div>
      <WeightSection {...{ measure, list, today }} goal={aimed} />
    </div>
  );
}
