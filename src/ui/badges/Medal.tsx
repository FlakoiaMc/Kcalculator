import type { BadgeFamily, BadgeView } from '../../core/badges.ts';
import styles from './Badges.module.css';

/** Une forme et une couleur par famille, dans un carré de 64 ; `y` : le milieu du nombre. */
const SHAPES: Record<BadgeFamily, { d: string; color: string; y?: number }> = {
  streak: { color: 'protein', d: 'M32 4 56 18V46L32 60 8 46V18Z' },
  meals: { color: 'carbs', d: 'M32 5a27 27 0 1 1 0 54a27 27 0 1 1 0-54Z' },
  photos: { color: 'sugars', d: 'M20 7H44A13 13 0 0 1 57 20V44A13 13 0 0 1 44 57H20A13 13 0 0 1 7 44V20A13 13 0 0 1 20 7Z' },
  budget: { color: 'fiber', d: 'M32 4 56 12V32C56 46 46 55 32 60 18 55 8 46 8 32V12Z', y: 31 },
  weighings: { color: 'salt', d: 'M22 6H42L58 22V42L42 58H22L6 42V22Z' },
  recipes: { color: 'fat', d: flower() },
  water: { color: 'water', d: 'M32 4C41 15 54 27 54 39A22 22 0 1 1 10 39C10 27 23 15 32 4Z', y: 40 },
};

/** Huit pétales. */
function flower(): string {
  const at = (i: number) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)].map((x) => (32 + 24 * x).toFixed(1)).join(' ');
  return `M${at(0)}${Array.from({ length: 8 }, (_, i) => `A10.5 10.5 0 0 1 ${at(i + 1)}`).join('')}Z`;
}

/** La médaille d'un jalon. Atteinte : sa couleur ; à venir : grise, et son contour avance. Le nom est écrit à côté. */
export function Medal({ badge: { family, step, count, day } }: { badge: BadgeView }) {
  const { d, color, y = 32 } = SHAPES[family];
  const share = Math.min(1, count / step);
  return (
    <svg className={styles.medal} viewBox="0 0 64 64" aria-hidden="true">
      <path d={d} fill={day ? `var(--${color}-soft)` : 'var(--fill)'} stroke={day ? `var(--${color})` : 'var(--line)'} />
      {!day && share > 0 && <path d={d} fill="none" stroke="var(--text-2)" pathLength={100} strokeDasharray={`${100 * share} 100`} />}
      <text x="32" y={y} className={day ? undefined : styles.ahead}>
        {step}
      </text>
    </svg>
  );
}
