import { fmtGrams, fmtKcal } from '../../core/format.ts';
import type { EntryTotal } from '../../core/types.ts';
import { sumText } from '../home/amounts.ts';
import { Card, MacroBar, MacroRow, MACROS } from '../kit/index.ts';
import styles from './Entry.module.css';

/** Ce qu'apporte l'entrée, portions comprises. */
export function EntryTotals({ total }: { total: EntryTotal }) {
  return (
    <Card>
      <div className={styles.total} role="group" aria-label="Total de l'entrée">
        <p className={styles.kcal}>{sumText(fmtKcal, total.kcal, total.kcal_unknown, total.lines)}</p>
        <MacroRow>
          {MACROS.map(({ key }) => (
            <MacroBar key={key} macro={key} ratio={null}>
              {sumText(fmtGrams, total[key], total[`${key}_unknown`], total.lines)}
            </MacroBar>
          ))}
        </MacroRow>
      </div>
    </Card>
  );
}
