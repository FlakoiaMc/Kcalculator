import { useId } from 'react';
import { cx } from './cx.ts';
import styles from './Gauge.module.css';
import { Hatch } from './Hatch.tsx';
import { Icon, type IconName } from './Icon.tsx';

/** La couleur d'une mesure (E3) : une macro, ou `guide`, le gris des repères et du score. */
export type Tone = 'protein' | 'carbs' | 'fat' | 'guide';
/** Donne --tile, --tone et --on-tone à ce qu'elle entoure. */
export const toneClass = (tone: Tone): string => styles[tone]!;

interface GaugeProps {
  /** Fait ÷ visé. Au-delà de 1, l'anneau entier vaut ce qui est fait et la part en trop est hachurée. null : rien à viser. */
  ratio: number | null;
  tone: Tone;
  icon: IconName;
  size?: 'small' | 'large';
}

/** Un anneau et son pictogramme, sur un rond blanc. Muet pour VoiceOver : le nombre voisin dit tout. */
export function Gauge({ ratio, tone, icon, size }: GaugeProps) {
  const id = useId();
  const over = ratio !== null && ratio > 1;
  // Un dépassement d'un gramme se voit : la part hachurée garde cinq centièmes.
  const filled = 100 * (over ? Math.min(1 / ratio, 0.95) : Math.max(ratio ?? 0, 0));
  const arc = (length: number, start = 0) => ({
    ...{ cx: 50, cy: 50, r: 44, pathLength: 100 },
    strokeDasharray: `${length} 100`,
    transform: `rotate(${start * 3.6 - 90} 50 50)`,
  });
  return (
    <span className={cx(styles.gauge, styles[tone], size && styles[size])} aria-hidden="true" data-decor>
      <svg viewBox="0 0 100 100">
        {over && <Hatch id={id} />}
        <circle className={cx(styles.track, ratio === null && styles.free)} cx={50} cy={50} r={44} />
        {ratio === null && [38.8, 49.1].map((r) => <circle key={r} className={styles.edge} cx={50} cy={50} r={r} />)}
        {over && <circle className={styles.over} stroke={`url(#${id})`} {...arc(100 - filled - 1.8, filled + 0.9)} />}
        {filled > 0.5 && <circle className={cx(styles.arc, over && styles.cut)} {...arc(filled)} />}
      </svg>
      <Icon name={icon} size="44%" />
    </span>
  );
}
