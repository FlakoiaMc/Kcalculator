import { fmtKcal } from '../../core/format.ts';
import type { EntryView } from '../../db/journal.ts';
import { sumText } from '../home/amounts.ts';
import { MealPicture, pastelOf } from '../picture/MealPicture.tsx';
import styles from './Meal.module.css';

/** L'image défilée, ce que la barre en garde (partie 6) : la vignette, le nom, les calories. */
export function Compact({ view: { entry, title, total, lines, picture } }: { view: EntryView }) {
  const [, before, number] = /^(au moins )?(.*)\u00a0kcal$/.exec(sumText(fmtKcal, total.kcal, total.kcal_unknown, total.lines))!;
  return (
    <>
      <span className={styles.thumb}>
        <MealPicture picture={picture} lines={lines} pastel={pastelOf(entry.id)} />
      </span>
      <span className={styles.compact} aria-hidden="true">
        <b>{title}</b>
        {lines.length > 0 && (
          <span>
            {before}
            <b>{number}</b>
            {'\u00a0'}kcal
          </span>
        )}
      </span>
    </>
  );
}
