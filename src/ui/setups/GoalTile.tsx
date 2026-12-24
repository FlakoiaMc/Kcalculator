import { fmt } from '../../core/format.ts';
import styles from './GoalTile.module.css';

/** « −20 % », « +10 % », « 0 % ». */
export const signed = (delta: number): string => `${delta > 0 ? '+' : ''}${fmt(delta * 100)}\u00a0%`;

/** Le contenu d'une tuile d'objectif : l'écart en grand, le nom dessous. Setups en fait un bouton, l'estimation un choix. */
export function GoalFace({ label, delta, deltaId }: { label: string; delta: number; deltaId?: string }) {
  return (
    <span className={styles.face}>
      <span className={styles.name}>{label}</span>
      <span className={styles.delta} id={deltaId}>
        {signed(delta)}
      </span>
    </span>
  );
}
