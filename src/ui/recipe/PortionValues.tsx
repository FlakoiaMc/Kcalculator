import { fmtKcal } from '../../core/format.ts';
import type { Totals } from '../../core/types.ts';
import { BigKcal, KcalCard, MacroCards, MinorCard } from '../entry/Amounts.tsx';
import styles from '../entry/Entry.module.css';
import { sumText } from '../home/amounts.ts';

/** Ce qu'apporte une portion. `lines` : le nombre de lignes de la recette. */
export function PortionValues({ portion, lines }: { portion: Totals; lines: number }) {
  return (
    <div className={styles.total} role="group" aria-label="Valeurs d'une portion">
      <KcalCard note={portion.kcal_unknown > 0 && 'Il manque des valeurs.'}>
        <p>
          <BigKcal text={sumText(fmtKcal, portion.kcal, portion.kcal_unknown, lines)} />
        </p>
      </KcalCard>
      <MacroCards total={portion} lines={lines} />
      <MinorCard total={portion} lines={lines} />
    </div>
  );
}
