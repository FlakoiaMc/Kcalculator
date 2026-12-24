import type { ReactNode } from 'react';
import styles from './EmptyState.module.css';

/** Rien à montrer : une phrase, et de quoi continuer (boutons). */
export function EmptyState({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className={styles.empty}>
      <p>{text}</p>
      {children}
    </div>
  );
}
