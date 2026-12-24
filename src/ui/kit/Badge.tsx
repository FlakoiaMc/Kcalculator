import type { ReactNode } from 'react';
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

/** « CRU » en contour, « CUIT » en plein : le poids n'est pas le même, la différence doit sauter aux yeux (A11). */
export function StateTag({ state }: { state: 'cru' | 'cuit' | null }) {
  return state && <span className={styles[state]}>{state.toUpperCase()}</span>;
}

/** Un jour du bandeau (J24) : rien noté, de 90 à 110 % du budget, au-dessus, en dessous ou incomplet. */
export type DayStatus = 'empty' | 'good' | 'over' | 'under';

const DAY_STATUS: Record<DayStatus, string> = {
  empty: 'rien noté',
  good: 'dans le budget',
  over: 'au-dessus du budget',
  under: 'en dessous du budget ou incomplet',
};
export const dayStatusLabel = (status: DayStatus) => DAY_STATUS[status];

/** Couleur et forme : le point se lit aussi sans voir les couleurs. */
export function StatusDot({ status }: { status: DayStatus }) {
  return <span className={styles[status]} aria-hidden="true" />;
}
