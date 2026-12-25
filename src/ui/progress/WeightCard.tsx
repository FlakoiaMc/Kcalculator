import { leanMass } from '../../core/bodyGoal.ts';
import { dayTitle } from '../../core/day.ts';
import { fmt } from '../../core/format.ts';
import type { Measure, Reading, Weighing } from '../../core/trends.ts';
import type { BodyGoal } from '../../db/body.ts';
import { cx } from '../kit/cx.ts';
import { Icon, Line, Panel } from '../kit/index.ts';
import { push } from '../nav.ts';
import own from './Body.module.css';
import { aimText, MEASURES, worthText } from './body/measure.ts';
import styles from './Progress.module.css';
import { aimAt } from './weight.ts';
import { fmtKg } from './words.ts';

interface WeightCardProps {
  measure: Measure;
  /** La dernière mesure ; aucune : « ? ». */
  last: Reading | undefined;
  weights: readonly Weighing[];
  /** La part du chemin vers l'objectif ; null : rien à montrer. */
  share: number | null;
  goal: BodyGoal;
  today: string;
}

/** La dernière mesure et le chemin vers l'objectif (S2, S25). « Peser » est en tête de l'onglet (S1). */
export function WeightCard({ measure, last, weights, share, goal, today }: WeightCardProps) {
  const words = MEASURES[measure];
  const aimed = aimText(goal, measure);
  const weighed = measure === 'body_fat' && last && weights.find(({ day }) => day === last.day);
  const worth = goal.measure === measure && measure === 'body_fat' && worthText(weights, goal.body_fat);
  const choose = () => {
    if (!aimed && goal.measure !== measure) void aimAt(measure).catch(() => {}); // Pesées s'ouvre sur l'objectif demandé
    push({ name: 'weights' });
  };
  return (
    <Panel className={styles.half}>
      <h2 className={cx(styles.title, own.name)}>{words.name}</h2>
      <div>
        <p className={styles.big}>
          {last ? fmt(last.value, 1) : '?'}
          <small>{`\u00a0${words.unit}`}</small>
        </p>
        <p className={cx(styles.tiny, styles.day)}>{last ? dayTitle(last.day, today) : words.none}</p>
      </div>
      {weighed && <p className={styles.tiny}>{`${fmtKg(leanMass(weighed.kg, last.value))} de masse maigre`}</p>}
      <div className={own.foot}>
        {share !== null && (
          <>
            {/* Jamais « 100 % » avant d'y être. */}
            <p className={styles.tiny}>{fmt(Math.floor(share * 100 + 1e-9))}{'\u00a0'}% du chemin</p>
            <Line ratio={share} tone="guide" />
          </>
        )}
        <button type="button" className={styles.link} aria-label={aimed ? undefined : words.choose} onClick={choose}>
          {aimed ?? words.goal}
          <Icon name="next" size="1rem" />
        </button>
        {worth && <p className={cx(styles.tiny, own.close)}>{worth}</p>}
      </div>
    </Panel>
  );
}
