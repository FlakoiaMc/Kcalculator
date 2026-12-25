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
  /** L'état de chaque jour, et mangé ÷ budget, pour son anneau (J24). Rien tant que le jour n'est pas lu. */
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
            const coming = date > today; // ni anneau, ni jugement : on dit seulement s'il est déjà noté (J24)
            const says = ring && (coming && ring.status !== 'empty' ? 'déjà noté' : dayStatusLabel(ring.status));
            return (
              <button
                key={date}
                type="button"
                className={cx(styles.day, date === today && styles.today, coming && styles.future)}
                aria-label={says ? `${name}, ${says}` : name}
                aria-pressed={date === day}
                onClick={() => onPick(date)}
              >
                <span className={styles.letter}>{LETTERS[i]}</span>
                <span className={styles.number}>
                  {ring && !coming && <Halo {...ring} />}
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

/** Couleur et forme : l'état se lit aussi sans voir les couleurs. Vide et cerné, rien noté ; plein, dans le budget ; hachuré, au-dessus (J24). */
function Halo({ status, ratio }: DayRing) {
  const share = status === 'under' ? Math.max(4, Math.min(ratio, 0.96) * 100) : 100;
  const circle = { cx: 16, cy: 16, r: 14, pathLength: 100 };
  return (
    <svg className={cx(styles.halo, styles[status])} viewBox="0 0 32 32" aria-hidden="true">
      {status === 'under' && <circle className={styles.rest} {...circle} />}
      {/* Dix traits et leurs vides font le tour juste. */}
      <circle {...circle} strokeDasharray={status === 'over' ? '6.2 3.8' : `${share} 100`} transform="rotate(-90 16 16)" />
    </svg>
  );
}
