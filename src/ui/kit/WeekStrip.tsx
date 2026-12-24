import { addDays, dayLong, weekOf } from '../../core/day.ts';
import { dayStatusLabel, StatusDot, type DayStatus } from './Badge.tsx';
import { cx } from './cx.ts';
import { Pager } from './Pager.tsx';
import styles from './WeekStrip.module.css';

const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

interface WeekStripProps {
  day: string;
  today: string;
  onPick: (day: string) => void;
  /** Le point de chaque jour (J24) ; absent avant l'étape 8. */
  statusOf?: (day: string) => DayStatus | undefined;
}

/** Sept jours, du lundi au dimanche. Balayer change de semaine et garde le jour de la semaine (J10). */
export function WeekStrip({ day, today, onPick, statusOf }: WeekStripProps) {
  return (
    <Pager onTurn={(direction) => onPick(addDays(day, 7 * direction))}>
      {(offset) => (
        <div className={styles.week}>
          {weekOf(addDays(day, 7 * offset)).map((date, i) => {
            const status = statusOf?.(date);
            const name = dayLong(date, today);
            return (
              <button
                key={date}
                type="button"
                className={cx(styles.day, date === today && styles.today)}
                aria-label={status ? `${name}, ${dayStatusLabel(status)}` : name}
                aria-pressed={date === day}
                onClick={() => onPick(date)}
              >
                <span className={styles.letter}>{LETTERS[i]}</span>
                <span className={styles.number}>{Number(date.slice(8))}</span>
                {status && <StatusDot status={status} />}
              </button>
            );
          })}
        </div>
      )}
    </Pager>
  );
}
