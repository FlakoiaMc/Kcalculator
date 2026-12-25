import type { CSSProperties, ReactNode } from 'react';
import type { DayStatus } from '../../core/progress.ts';
import { cx } from './cx.ts';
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

/** Un pastel et le texte qui s'y lit (partie 6). Derrière une photo, il ne veut rien dire. */
export type Pastel = 'peach' | 'rose' | 'sage' | 'lavender' | 'butter' | 'sky' | 'hazelnut';
export const pastelStyle = (pastel: Pastel) => ({ '--tone': `var(--pastel-${pastel})`, '--on-tone': `var(--on-${pastel})` }) as CSSProperties;

/** Une catégorie, une section, un état : court, sur son pastel. */
export function Tag({ tone, icon, small, children }: { tone: Pastel; icon?: IconName; small?: boolean; children: ReactNode }) {
  return (
    <span className={cx(styles.tag, small && styles.small)} style={pastelStyle(tone)}>
      {icon && <Icon name={icon} size="1.15em" />}
      {children}
    </span>
  );
}

/** Ce que VoiceOver dit de l'anneau d'un jour (J24). */
const DAY_STATUS: Record<DayStatus, string> = {
  empty: 'rien noté',
  good: 'dans le budget',
  over: 'au-dessus du budget',
  under: 'en dessous du budget ou incomplet',
};
export const dayStatusLabel = (status: DayStatus) => DAY_STATUS[status];
