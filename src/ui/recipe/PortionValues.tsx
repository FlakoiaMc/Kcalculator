import { fmtGrams, fmtKcal } from '../../core/format.ts';
import type { Totals } from '../../core/types.ts';
import styles from '../entry/Entry.module.css';
import { sumText } from '../home/amounts.ts';
import { Card, MacroBar, MacroRow, MACROS } from '../kit/index.ts';

/** Ce qu'apporte une portion. `lines` : le nombre de lignes de la recette. */
export function PortionValues({ portion, lines }: { portion: Totals; lines: number }) {
  return (
    <Card>
      <div className={styles.total} role="group" aria-label="Valeurs d'une portion">
        <p className={styles.kcal}>{sumText(fmtKcal, portion.kcal, portion.kcal_unknown, lines)}</p>
        {portion.kcal_unknown > 0 && <p className={styles.note}>Il manque des valeurs.</p>}
        <MacroRow>
          {MACROS.map(({ key }) => (
            <MacroBar key={key} macro={key} ratio={null}>
              {sumText(fmtGrams, portion[key], portion[`${key}_unknown`], lines)}
            </MacroBar>
          ))}
        </MacroRow>
      </div>
    </Card>
  );
}
