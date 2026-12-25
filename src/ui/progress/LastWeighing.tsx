import { dayTitle } from '../../core/day.ts';
import { fmt, signed } from '../../core/format.ts';
import { changes, readings, type Weighing } from '../../core/trends.ts';
import { Icon, Panel } from '../kit/index.ts';
import { fmtFat } from './body/measure.ts';
import { shortDay } from './words.ts';
import styles from './Weights.module.css';

/** La dernière pesée en grand, avec la masse grasse qu'elle porte (S25), et l'écart depuis la première. Sans pesée, la carte est là quand même (S1). */
export function LastWeighing({ list, today }: { list: readonly Weighing[]; today: string }) {
  const last = list.at(-1);
  const step = changes(readings(list, 'kg'), today).at(-1)!.by; // « Depuis le début »
  return (
    <Panel className={styles.last}>
      <div className={styles.figures}>
        <p className={styles.number}>
          {last ? fmt(last.kg, 1) : '?'}
          <small>{'\u00a0'}kg</small>
        </p>
        <p className={styles.when}>{last ? dayTitle(last.day, today) : 'Pas encore de pesée'}</p>
        {last?.body_fat != null && <p className={styles.since}>{fmtFat(last.body_fat)} de masse grasse</p>}
        <p className={styles.since}>
          {step === null
            ? 'Une par jour suffit.'
            : `${signed(step, 1)}\u00a0kg depuis le ${shortDay(list[0]!.day, today)}`}
        </p>
      </div>
      <span className={styles.scale} aria-hidden="true" data-decor>
        <Icon name="scale" size={32} />
      </span>
    </Panel>
  );
}
