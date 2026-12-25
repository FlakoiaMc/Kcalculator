import { fmt, fmtGrams } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import { macroShares } from '../../core/shares.ts';
import type { EntryTotal } from '../../core/types.ts';
import { guideFigure, sumText } from '../home/amounts.ts';
import { cx, Gauge, MACROS, MINORS, StatCard, StatRow, toneClass, type Macro } from '../kit/index.ts';
import styles from './Meal.module.css';

interface MacroTilesProps {
  total: EntryTotal;
  /** La macro dont les lignes montrent leur part (J21). */
  macro: Macro | undefined;
  onMacro: (macro: Macro | undefined) => void;
}

/** Trois tuiles basses : l'anneau et le pourcentage disent la part de chaque macro dans les calories (J28). */
export function MacroTiles({ total, macro, onMacro }: MacroTilesProps) {
  const shares = macroShares(total);
  return (
    <div className={styles.macros}>
      {MACROS.map(({ key, label }) => {
        const text = sumText(fmtGrams, total[key], total[`${key}_unknown`], total.lines);
        const share = shares && `${fmt(round(100 * shares[key]))}\u00a0%`;
        const atLeast = text.startsWith('au moins ');
        return (
          <button
            key={key}
            type="button"
            className={cx(styles.macro, toneClass(key))}
            aria-pressed={macro === key}
            aria-label={[label, text, share && `${share} des calories`].filter(Boolean).join(', ')}
            onClick={() => onMacro(macro === key ? undefined : key)}
          >
            <Gauge ratio={shares && shares[key]} tone={key} icon={key} size="small" />
            <span className={styles.figures}>
              {atLeast && <small>au moins</small>}
              <b>{atLeast ? text.slice(9) : text}</b>
              <span>{label}</span>
              {share && <small>{share}</small>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** Fibres, sucres et sel, face au repère d'un adulte (J23) : les mêmes tuiles que sur l'accueil. */
export function MinorTiles({ total }: { total: EntryTotal }) {
  return (
    <div role="group" aria-label="Fibres, sucres et sel">
      <StatRow>
        {MINORS.map(({ key, label }) => (
          <StatCard key={key} label={label} {...guideFigure(key, total[key], total[`${key}_unknown`], total.lines)} tone="guide" icon={key} />
        ))}
      </StatRow>
    </div>
  );
}
