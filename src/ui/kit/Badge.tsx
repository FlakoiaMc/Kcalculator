import type { ReactNode } from 'react';
import type { DayStatus } from '../../core/progress.ts';
import { Icon, type IconName } from './Icon.tsx';
import styles from './Badge.module.css';

/** Une courte étiquette : « valeurs douteuses », « ≈ », « supposé ». Le motif complet se dit ailleurs. */
export function Badge({ icon, children }: { icon?: IconName; children: ReactNode }) {
  return (
    <span className={styles.badge}>
      {icon && <Icon name={icon} size="0.85rem" />}
      {children}
    </span>
  );
}

/** « cru » en contour, « cuit » en plein : le poids n'est pas le même, la différence se voit sans la lire (A11). */
export function StateTag({ state }: { state: 'cru' | 'cuit' | null }) {
  return state && <span className={styles[state]}>{state}</span>;
}

/** Ce que VoiceOver dit de l'anneau d'un jour (J24). */
const DAY_STATUS: Record<DayStatus, string> = {
  empty: 'rien noté',
  good: 'dans le budget',
  over: 'au-dessus du budget',
  under: 'en dessous du budget ou incomplet',
};
export const dayStatusLabel = (status: DayStatus) => DAY_STATUS[status];
