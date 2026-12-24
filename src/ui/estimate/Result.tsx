import type { ReactNode } from 'react';
import type { Estimate } from '../../core/estimate.ts';
import { fmtGrams, fmtKcal } from '../../core/format.ts';
import type { Target } from '../../core/types.ts';
import type { Macro } from '../kit/index.ts';
import { Overview } from '../targets/Overview.tsx';
import styles from './Estimate.module.css';

interface ResultProps {
  /** null : le corps n'est pas complet. */
  shown: Estimate | null;
  current: Target | null;
  message: string | null;
  /** Les boutons. */
  children: ReactNode;
}

/** Le résultat, fixe en bas : il suit chaque frappe (C15). */
export function Result({ shown, current, message, children }: ResultProps) {
  const text = (macro: Macro) => (shown ? `${fmtGrams(shown.target[macro])} · ${shown.percents[macro]}\u00a0%` : fmtGrams(null));
  return (
    <div className={styles.foot} role="group" aria-label="Résultat">
      <Overview
        kcal={shown && shown.target.kcal}
        macros={shown?.target ?? { protein: null, carbs: null, fat: null }}
        texts={{ protein: text('protein'), carbs: text('carbs'), fat: text('fat') }}
        unit="kcal"
        aside={current && <span className={styles.current}>Cible actuelle : {fmtKcal(current.kcal)}</span>}
      />
      <p className={styles.message} role="status">
        {message}
      </p>
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
