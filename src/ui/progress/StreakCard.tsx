import { dayLong, weekOf } from '../../core/day.ts';
import { fmt, plural } from '../../core/format.ts';
import { cx } from '../kit/cx.ts';
import { Button, Icon, Panel } from '../kit/index.ts';
import { openSheet, setDay } from '../nav.ts';
import { daysText } from './words.ts';
import styles from './Progress.module.css';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

/** Noter dans la journée d'aujourd'hui, quel que soit le jour resté sur l'accueil. */
export function noteMeal(today: string) {
  setDay(today);
  openSheet({ name: 'add' });
}

/** La série (S5) : les jours d'affilée, la semaine en cours, le total. */
export function StreakCard({ current, noted, days, today }: { current: number; noted: number; days: ReadonlySet<string>; today: string }) {
  return (
    <Panel className={cx(styles.half, styles.streak)}>
      <h2 className={styles.title}>Série</h2>
      <p className={styles.fire}>
        <span data-decor>
          <Icon name="flame" size="3.25rem" />
        </span>
        <span>
          <span className={styles.big}>{fmt(current)}</span>
          <span className={styles.tiny}> {plural(current, 'jour')} d'affilée</span>
        </span>
      </p>
      <ul className={styles.week} aria-label="Cette semaine">
        {weekOf(today).map((day, i) => (
          <li key={day} className={cx(days.has(day) && styles.done, day > today && styles.later)}>
            <span aria-hidden="true">{LETTERS[i]}</span>
            <span className={styles.tick} data-decor>
              {days.has(day) && <Icon name="check" size="0.7rem" />}
            </span>
            <span className={styles.hidden}>
              {dayLong(day, today)}, {days.has(day) ? 'noté' : day > today ? 'à venir' : 'rien noté'}
            </span>
          </li>
        ))}
      </ul>
      {noted ? (
        <p className={styles.tiny}>{daysText(noted)} en tout</p>
      ) : (
        <Button onPress={() => noteMeal(today)}>Noter un repas</Button>
      )}
    </Panel>
  );
}
