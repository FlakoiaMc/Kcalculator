import { fmt } from '../../../core/format.ts';
import type { RecipeCard } from '../../../core/recipeSearch.ts';
import { Icon } from '../../kit/index.ts';
import styles from './Tab.module.css';

/** Les calories d'une part et les minutes (R21). Inconnues : « ? » (règle 3). */
export const Facts = ({ card: { kcal, minutes } }: { card: RecipeCard }) => (
  <span className={styles.facts}>
    <span className={styles.kcal}>
      <b>{kcal === null ? '?' : fmt(kcal)}</b>
      {'\u00a0'}kcal
    </span>
    <span className={styles.minutes}>
      <Icon name="clock" size="0.95rem" />
      {minutes ?? '?'}
      {'\u00a0'}min
    </span>
  </span>
);
