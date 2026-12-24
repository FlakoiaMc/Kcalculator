import type { CSSProperties, ReactNode } from 'react';
import { cx } from './cx.ts';
import { Gauge, type Tone } from './Gauge.tsx';
import type { IconName } from './Icon.tsx';
import styles from './Stats.module.css';

/** Une carte libre : coins de 24, ombre douce. */
export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(styles.panel, className)}>{children}</div>;
}

interface HeroProps {
  /** Le rendu de headline() : « au plus », « 1 895 », « kcal restantes ». */
  prefix?: string;
  number: string;
  suffix: string;
  /** Mangé ÷ budget ; null : pas de cible. */
  ratio: number | null;
  /** Bascule reste ou mangé (J11). */
  onPress: () => void;
  /** Sous le nombre : le bouton « 1 961 − 633 ». */
  children?: ReactNode;
}

/** Les calories du jour : un très grand nombre à gauche, l'anneau et sa flamme à droite. */
export function Hero({ prefix, number, suffix, ratio, onPress, children }: HeroProps) {
  return (
    <div className={cx(styles.panel, styles.hero)}>
      <div className={styles.heroText}>
        <button
          type="button"
          className={styles.big}
          style={{ '--chars': Math.max(number.length, 5) } as CSSProperties}
          aria-label={[prefix, number, suffix].filter(Boolean).join(' ')}
          onClick={onPress}
        >
          {prefix && <span className={styles.small}>{prefix}</span>}
          <span className={styles.number}>{number}</span>
          <span className={styles.small}>{suffix}</span>
        </button>
        {children}
      </div>
      <Gauge ratio={ratio} tone="text" icon="flame" large />
    </div>
  );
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
  /** Sous le nom : « restantes », « repère 30 g ». */
  state?: ReactNode;
  ratio: number | null;
  tone: Tone;
  icon: IconName;
}

/** Un nutriment : son nombre, son nom, son anneau. Trois côte à côte dans StatRow. */
export function StatCard({ label, value, goal, prefix, state, ratio, tone, icon }: StatCardProps) {
  return (
    <div className={cx(styles.panel, styles.stat)}>
      <div className={styles.figures}>
        {prefix && <div className={styles.tiny}>{prefix}</div>}
        <div className={styles.amount}>
          {value}
          {goal && <span className={styles.goal}> {goal}</span>}
        </div>
        <div className={styles.label}>{label}</div>
        {state && <div className={styles.tiny}>{state}</div>}
      </div>
      <Gauge ratio={ratio} tone={tone} icon={icon} />
    </div>
  );
}

/** Trois cartes de front ; une par ligne quand le texte grandit. */
export function StatRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}
