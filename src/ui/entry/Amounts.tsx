import type { ReactNode } from 'react';
import { fmt, fmtGrams } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import { macroShares } from '../../core/shares.ts';
import type { Totals } from '../../core/types.ts';
import { sumText } from '../home/amounts.ts';
import { Icon, MACROS, Panel, StatCard, StatRow, type Macro } from '../kit/index.ts';
import styles from './Entry.module.css';

/** Les valeurs d'un repas, d'une portion ou d'un produit : les mêmes cartes partout. */

/** « au moins 1 140 kcal » : le nombre en très grand, les mots en petit. */
export function BigKcal({ text }: { text: string }) {
  const [, before, number] = /^(au moins )?(.*)\u00a0kcal$/.exec(text)!;
  return (
    <>
      {before && <small>{before}</small>}
      {number}
      <small>{'\u00a0'}kcal</small>
    </>
  );
}

/** La carte « Calories » : sa flamme, son nombre. */
export function KcalCard({ children, note }: { children: ReactNode; note?: string | false }) {
  return (
    <Panel>
      <div className={styles.kcalCard}>
        <span className={styles.flame} data-decor>
          <Icon name="flame" size={26} />
        </span>
        <div className={styles.kcalText}>
          <div className={styles.kcal}>{children}</div>
          <p className={styles.name}>Calories</p>
          {note && <p className={styles.note}>{note}</p>}
        </div>
      </div>
    </Panel>
  );
}

interface SumProps {
  total: Totals;
  /** Combien de lignes font ce total : aucune connue, il est « ? » (J19). */
  lines: number;
}

interface MacroCardsProps extends SumProps {
  /** La macro dont les lignes montrent leur part (J21). */
  macro?: Macro | undefined;
  onMacro?: (macro: Macro | undefined) => void;
}

/** Une carte par macro ; l'anneau : sa part dans les calories. */
export function MacroCards({ total, lines, macro, onMacro }: MacroCardsProps) {
  const shares = macroShares(total);
  return (
    <StatRow>
      {MACROS.map(({ key, label }) => {
        const text = sumText(fmtGrams, total[key], total[`${key}_unknown`], lines);
        const share = shares && `${fmt(round(100 * shares[key]))}\u00a0%`;
        const atLeast = text.startsWith('au moins ');
        const card = (
          <StatCard
            key={key}
            label={label}
            {...(atLeast && { prefix: 'au moins' })}
            value={atLeast ? text.slice(9) : text}
            {...(share && { state: `${share} des\u00a0kcal` })}
            ratio={shares && shares[key]}
            tone={key}
            icon={key}
          />
        );
        if (!onMacro) return card;
        return (
          <button
            key={key}
            type="button"
            className={styles.macro}
            aria-pressed={macro === key}
            aria-label={[label, text, share && `${share} des calories`].filter(Boolean).join(', ')}
            onClick={() => onMacro(macro === key ? undefined : key)}
          >
            {card}
          </button>
        );
      })}
    </StatRow>
  );
}

const MINOR = [
  { key: 'fiber', label: 'Fibres', decimals: 0 },
  { key: 'sugars', label: 'Sucres', decimals: 0 },
  { key: 'salt', label: 'Sel', decimals: 1 },
] as const;

/** Fibres, sucres et sel (J23) : trois petits nombres. */
export function MinorCard({ total, lines }: SumProps) {
  return (
    <Panel>
      <div className={styles.minors}>
        {MINOR.map(({ key, label, decimals }) => {
          const text = sumText((x) => fmtGrams(x, decimals), total[key], total[`${key}_unknown`], lines);
          const [, before, grams] = /^(au moins )?(.*)$/.exec(text)!;
          return (
            <div key={key} className={styles.minor}>
              <span className={styles[key]} data-decor>
                <Icon name={key} size="1.1rem" />
              </span>
              <p>
                <span className={styles.grams}>
                  {before && <small>{before}</small>}
                  {grams}
                </span>
                <span className={styles.name}>{label}</span>
              </p>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
