import { addDays, dayLong, weekOf } from '../../core/day.ts';
import type { DayStatus } from '../../core/progress.ts';
import { dayStatusLabel } from './Badge.tsx';
import { cx } from './cx.ts';
import { Pager } from './Pager.tsx';
import styles from './WeekStrip.module.css';

export const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export interface DayRing {
  status: DayStatus;
  ratio: number;
}

interface WeekStripProps {
  day: string;
  today: string;
  onPick: (day: string) => void;
  /** L'anneau de chaque jour (J24) : son état, et mangé ÷ budget. Rien tant que le jour n'est pas lu. */
  ringOf?: (day: string) => DayRing | undefined;
}

/** Sept jours, du lundi au dimanche. Balayer change de semaine et garde le jour de la semaine (J10). */
export function WeekStrip({ day, today, onPick, ringOf }: WeekStripProps) {
  return (
    <Pager onTurn={(direction) => onPick(addDays(day, 7 * direction))}>
      {(offset) => (
        <div className={styles.week}>
          {weekOf(addDays(day, 7 * offset)).map((date, i) => {
            const ring = ringOf?.(date);
            const name = dayLong(date, today);
            return (
              <button
                key={date}
                type="button"
                className={cx(styles.day, date === today && styles.today)}
                aria-label={ring ? `${name}, ${dayStatusLabel(ring.status)}` : name}
                aria-pressed={date === day}
                onClick={() => onPick(date)}
              >
                <span className={styles.letter}>{LETTERS[i]}</span>
                <span className={styles.number}>
                  {ring && <Halo {...ring} future={date > today} />}
                  {Number(date.slice(8))}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Pager>
  );
}

/** Couleur et forme : l'état se lit aussi sans voir les couleurs. Pointillé, rien noté ; plein, dans le budget ; coupé, au-dessus. */
function Halo({ status, ratio, future }: DayRing & { future: boolean }) {
  if (future && status === 'empty') return null; // demain n'est pas « rien noté »
  const share = status === 'under' ? Math.max(4, Math.min(ratio, 0.96) * 100) : status === 'over' ? 91 : 100;
  return (
    <svg className={cx(styles.halo, styles[status])} viewBox="0 0 34 34" aria-hidden="true">
      {status === 'under' && <circle className={styles.rest} cx={17} cy={17} r={15.5} />}
      <circle
        {...{ cx: 17, cy: 17, r: 15.5, pathLength: 100 }}
        strokeDasharray={status === 'empty' ? '2.6 3.65' : `${share} 100`}
        transform={`rotate(${status === 'over' ? -74 : -90} 17 17)`}
      />
    </svg>
  );
}
