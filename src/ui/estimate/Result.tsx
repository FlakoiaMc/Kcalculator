import type { ReactNode } from 'react';
import type { Estimate } from '../../core/estimate.ts';
import { fmt, fmtKcal } from '../../core/format.ts';
import type { Target } from '../../core/types.ts';
import { MacroDot, MACROS } from '../kit/index.ts';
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
  return (
    <div className={styles.foot} role="group" aria-label="Résultat">
      <div className={styles.result}>
        <span className={styles.kcal}>{fmtKcal(shown && shown.target.kcal)}</span>
        {shown && (
          <span className={styles.small}>
            {MACROS.map(({ key, letter }) => (
              <span key={key}>
                <MacroDot macro={key} /> {letter} {fmt(shown.target[key])}
                {'\u00a0'}g · {shown.percents[key]}
                {'\u00a0'}%
              </span>
            ))}
          </span>
        )}
      </div>
      {current && (
        <p className={styles.current}>
          Cible actuelle : {fmtKcal(current.kcal)} · P{'\u00a0'}{current.protein} · G{'\u00a0'}{current.carbs} · L{'\u00a0'}
          {current.fat}
        </p>
      )}
      <p className={styles.message} role="status">
        {message}
      </p>
      <div className={styles.actions}>{children}</div>
    </div>
  );
}
