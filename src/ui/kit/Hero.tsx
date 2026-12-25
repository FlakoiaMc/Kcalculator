import type { CSSProperties, ReactNode } from 'react';
import type { Block } from '../../core/gauge.ts';
import { BlockArc } from './Blocks.tsx';
import { cx } from './cx.ts';
import styles from './Hero.module.css';
import stats from './Stats.module.css';

interface HeroProps {
  blocks: readonly Block[];
  /** Le rendu de headline() : « au plus », « 1 895 », « kcal restantes ». */
  prefix?: string;
  number: string;
  suffix: string;
  /** Ce que dit VoiceOver, si les trois morceaux ne suffisent pas. */
  label?: string;
  /** De trop : le mot passe sur l'encre. */
  over?: boolean;
  onPress: () => void;
  /** Sous le nombre, dans l'arc : le bouton « 1 961 − 633 ». */
  chip?: ReactNode;
  /** Sous la jauge : sa légende. */
  children?: ReactNode;
}

/** Le grand nombre d'une page, au centre de sa jauge à blocs (J32). */
export function Hero({ blocks, prefix, number, suffix, label, over, onPress, chip, children }: HeroProps) {
  return (
    <div className={cx(stats.panel, styles.hero)} data-gauge>
      <BlockArc blocks={blocks}>
        <button
          type="button"
          className={styles.big}
          style={{ '--chars': Math.max(number.length, 3) } as CSSProperties}
          aria-label={label ?? [prefix, number, suffix].filter(Boolean).join(' ')}
          onClick={onPress}
        >
          {prefix && <span className={cx(styles.small, styles.prefix)}>{prefix}</span>}
          <span className={styles.number}>{number}</span>
          <span className={cx(styles.small, over && styles.over)}>{suffix}</span>
        </button>
        {chip && <span className={styles.chip}>{chip}</span>}
      </BlockArc>
      {children}
    </div>
  );
}
