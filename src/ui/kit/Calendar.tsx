import { useState } from 'react';
import { addDays, dayLong, monthGrid } from '../../core/day.ts';
import { IconButton } from './Button.tsx';
import { cx } from './cx.ts';
import { Pager } from './Pager.tsx';
import { LETTERS } from './WeekStrip.tsx';
import styles from './Calendar.module.css';

interface CalendarProps {
  /** Un jour, ou plusieurs (« Copier vers », étape 6). Le premier dit quel mois montrer. */
  selected: readonly string[];
  today: string;
  /** Un jour touché : à l'appelant de le choisir, ou de l'ajouter et le retirer. */
  onPick: (day: string) => void;
}

const monthAfter = (month: string, n: number) => addDays(`${month}-15`, 30 * n).slice(0, 7);

/** Un mois, sans limite avant ni après. Se balaie, ou se tourne par ses deux boutons. */
export function Calendar({ selected, today, onPick }: CalendarProps) {
  const [month, setMonth] = useState((selected[0] ?? today).slice(0, 7));
  const turn = (direction: 1 | -1) => setMonth(monthAfter(month, direction));
  return (
    <div>
      <div className={styles.head}>
        <IconButton label="Mois précédent" icon="back" onPress={() => turn(-1)} />
        <h3 className={styles.month} aria-live="polite">
          {monthTitle(month)}
        </h3>
        <IconButton label="Mois suivant" icon="next" onPress={() => turn(1)} />
      </div>
      <Pager onTurn={turn}>{(offset) => <Month month={monthAfter(month, offset)} {...{ selected, today, onPick }} />}</Pager>
    </div>
  );
}

/** « décembre 2026 » : le mois et l'année d'une date écrite en entier. */
const monthTitle = (month: string) => `${dayLong(`${month}-02`, month).split(' ')[2]} ${month.slice(0, 4)}`;

function Month({ month, selected, today, onPick }: CalendarProps & { month: string }) {
  return (
    <div className={styles.grid}>
      {LETTERS.map((letter, i) => (
        <span key={i} className={styles.letter} aria-hidden="true">
          {letter}
        </span>
      ))}
      {monthGrid(month)
        .flat()
        .map((day) =>
          day.startsWith(month) ? (
            <button
              key={day}
              type="button"
              className={cx(styles.day, day === today && styles.today)}
              aria-label={dayLong(day, today)}
              aria-pressed={selected.includes(day)}
              onClick={() => onPick(day)}
            >
              <span>{Number(day.slice(8))}</span>
            </button>
          ) : (
            <span key={day} />
          ),
        )}
    </div>
  );
}
