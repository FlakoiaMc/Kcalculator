import { dayTitle } from '../../core/day.ts';
import { fmt } from '../../core/format.ts';
import { cx } from '../kit/cx.ts';
import { Button, Icon, Panel } from '../kit/index.ts';
import { push } from '../nav.ts';
import { goalShare, type Weighing } from '../../core/trends.ts';
import { fmtKg } from './words.ts';
import styles from './Progress.module.css';

interface WeightCardProps {
  /** La plus ancienne d'abord. */
  list: readonly Weighing[];
  goal: number | null;
  today: string;
  onWeigh: () => void;
}

/** La dernière pesée, le chemin vers le poids visé, « Peser » (S1, S2). */
export function WeightCard({ list, goal, today, onWeigh }: WeightCardProps) {
  const last = list.at(-1);
  const share = last && goal !== null ? goalShare(list[0]!.kg, last.kg, goal) : null;
  return (
    <Panel className={styles.half}>
      <h2 className={styles.title}>Poids</h2>
      <div>
        <p className={styles.big}>
          {last ? fmt(last.kg, 1) : '?'}
          <small>{'\u00a0'}kg</small>
        </p>
        <p className={cx(styles.tiny, styles.day)}>{last ? dayTitle(last.day, today) : 'Pas encore de pesée'}</p>
      </div>
      <div className={styles.track} aria-hidden="true">
        <div style={{ width: `${(share ?? 0) * 100}%` }} />
      </div>
      <button
        type="button"
        className={styles.link}
        aria-label={goal === null ? 'Choisir un poids visé' : undefined}
        onClick={() => push({ name: 'weights' })}
      >
        {goal === null ? 'Poids visé' : `Visé : ${fmtKg(goal)}`}
        <Icon name="next" size="1rem" />
      </button>
      <div className={styles.ink}>
        <Button onPress={onWeigh}>Peser</Button>
      </div>
    </Panel>
  );
}
