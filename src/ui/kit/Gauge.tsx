import { cx } from './cx.ts';
import styles from './Gauge.module.css';
import { Icon, type IconName } from './Icon.tsx';

/** La couleur d'une mesure. `text` : les calories, en noir ou en blanc. */
export type Tone = 'text' | 'accent' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugars' | 'salt' | 'water';

interface GaugeProps {
  /** Fait ÷ visé. Au-delà de 1, l'anneau entier vaut ce qui est fait et une coupure marque la limite. null : rien à viser. */
  ratio: number | null;
  tone: Tone;
  icon: IconName;
  large?: boolean;
}

/** Un anneau et son pictogramme. Muet pour VoiceOver : le nombre voisin dit tout. */
export function Gauge({ ratio, tone, icon, large }: GaugeProps) {
  const over = ratio !== null && ratio > 1;
  const filled = Math.min(Math.max(ratio ?? 0, 0), 1) * 100;
  const arc = (length: number, start = 0) => ({
    ...{ cx: 50, cy: 50, r: 44, pathLength: 100 },
    strokeDasharray: `${length} 100`,
    transform: `rotate(${start * 3.6 - 90} 50 50)`,
  });
  return (
    <span className={cx(styles.gauge, styles[tone], large && styles.large)} aria-hidden="true" data-decor>
      <svg viewBox="0 0 100 100">
        <circle className={cx(styles.track, ratio === null && styles.free)} cx={50} cy={50} r={44} pathLength={100} />
        {filled > 0.5 && <circle className={styles.arc} {...arc(filled)} />}
        {over && <circle className={styles.limit} {...arc(2, 100 / ratio - 1)} />}
      </svg>
      <Icon name={icon} size="40%" />
    </span>
  );
}
