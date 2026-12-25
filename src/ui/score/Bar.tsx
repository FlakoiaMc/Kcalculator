import type { ScorePart } from '../../core/score.ts';
import { cx, Icon, type IconName } from '../kit/index.ts';
import styles from './Score.module.css';

type Part = ScorePart['key'];
const ICONS: Record<Part, IconName> = { kcal: 'flame', protein: 'protein', fiber: 'fiber', sugars: 'sugars', salt: 'salt' };

/** Une barre fine ; le nombre est écrit à côté. `ratio` : de 0 à 1. `part` : sa couleur, la même que sur l'accueil. */
export function Bar({ ratio, part = 'kcal' }: { ratio: number; part?: Part }) {
  return (
    <span className={cx(styles.bar, styles[part])} style={{ display: 'block' }} aria-hidden="true">
      <span style={{ width: `${100 * ratio}%` }} />
    </span>
  );
}

/** Le pictogramme d'une part, dans un rond à sa couleur. */
export function PartIcon({ part }: { part: Part }) {
  return (
    <span className={cx(styles.icon, styles[part])} data-decor>
      <Icon name={ICONS[part]} size={22} />
    </span>
  );
}
