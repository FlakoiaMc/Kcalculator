import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx.ts';
import styles from './Ring.module.css';

/** L'anneau est ouvert en bas, sur 76° : l'addition se loge dans l'ouverture. */
const SWEEP = 284;
const START = 90 + (360 - SWEEP) / 2;
const RADIUS = 46;

interface RingProps {
  /** Mangé ÷ budget (partie 6). null : pas de cible, pas d'anneau. */
  ratio: number | null;
  /** Dans l'ouverture du bas : le bouton « 1 961 − 633 ». */
  foot?: ReactNode;
  /** Au centre : BigNumber. */
  children: ReactNode;
}

/** Muet pour VoiceOver : le grand chiffre dit tout. */
export function Ring({ ratio, foot, children }: RingProps) {
  // Au-delà du budget, l'anneau entier vaut ce qui est mangé ; une coupure marque où le budget s'arrête.
  const over = ratio !== null && ratio > 1;
  const filled = ratio === null ? 0 : Math.min(ratio, 1) * SWEEP;
  const arc = (length: number, offset = 0) => ({
    cx: 50,
    cy: 50,
    r: RADIUS,
    pathLength: 360,
    strokeDasharray: `${length} 360`,
    transform: `rotate(${START + offset} 50 50)`,
  });
  return (
    <div className={cx(styles.ring, ratio === null && styles.bare)}>
      {ratio !== null && (
        <svg viewBox="0 0 100 100" className={styles.drawing} aria-hidden="true">
          <circle className={styles.track} {...arc(SWEEP)} />
          {filled > 0 && <circle className={styles.arc} {...arc(filled)} />}
          {over && <circle className={styles.limit} {...arc(2.2, SWEEP / ratio - 1.1)} />}
        </svg>
      )}
      <div className={styles.center}>{children}</div>
      {foot && <div className={styles.foot}>{foot}</div>}
    </div>
  );
}

interface BigNumberProps {
  /** Le rendu de headline() : « au plus », « 1 895 », « kcal restantes ». */
  prefix?: string;
  number: string;
  suffix: string;
  /** Bascule reste ou mangé (J11). */
  onPress: () => void;
}

export function BigNumber({ prefix, number, suffix, onPress }: BigNumberProps) {
  return (
    <button
      type="button"
      className={styles.big}
      style={{ '--chars': Math.max(number.length, 5) } as CSSProperties}
      aria-label={[prefix, number, suffix].filter(Boolean).join(' ')}
      onClick={onPress}
    >
      {prefix && <span className={styles.prefix}>{prefix}</span>}
      <span className={styles.number}>{number}</span>
      <span className={styles.suffix}>{suffix}</span>
    </button>
  );
}
