import type { ReactNode } from 'react';
import { cx } from './cx.ts';
import { Gauge, toneClass, type Tone } from './Gauge.tsx';
import type { IconName } from './Icon.tsx';
import styles from './Stats.module.css';

/** Une carte libre : coins de 26, ombre douce. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(styles.panel, className)}>{children}</div>;
}

interface StatCardProps {
  /** « Protéines ». */
  label: string;
  /** « 105 g ». */
  value: ReactNode;
  /** À la suite, plus discret : « / 150 g ». */
  goal?: ReactNode;
  /** Au-dessus du nombre : « au plus ». */
  prefix?: ReactNode;
  /** Sous le nom : « restantes », « viser 30 g ». */
  state?: ReactNode;
  ratio: number | null;
  tone: Tone;
  icon: IconName;
}

/** Un nutriment (J26) : son anneau, son nombre, son nom, son état, sur sa couleur. Trois côte à côte dans StatRow. */
export function StatCard({ label, value, goal, prefix, state, ratio, tone, icon }: StatCardProps) {
  return (
    <div className={cx(styles.tile, toneClass(tone))}>
      <Gauge ratio={ratio} tone={tone} icon={icon} />
      <div className={styles.figures}>
        {prefix && <div className={styles.tiny}>{prefix}</div>}
        <div className={styles.amount}>
          {value}
          {goal && <span className={styles.goal}> {goal}</span>}
        </div>
        <div className={styles.label}>{label}</div>
        {state && <div className={styles.tiny}>{state}</div>}
      </div>
    </div>
  );
}

/** Trois tuiles de front ; une par ligne quand le texte grandit. */
export function StatRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}
