import type { Category } from '../../../core/dish.ts';
import type { RecipeCard } from '../../../core/recipeSearch.ts';
import { cx, pastelStyle } from '../../kit/index.ts';
import { useDish } from '../../library.ts';
import { push } from '../../nav.ts';
import { pastelOf } from '../../picture/MealPicture.tsx';
import { CategoryTags } from '../CategoryTags.tsx';
import { DishPicture } from './DishPicture.tsx';
import { Facts } from './Facts.tsx';
import styles from './Tab.module.css';
import { spokenCard } from './words.ts';

/** Les autres sont à un toucher, dans « Tout voir ». */
const SHOWN = 10;

/** Une recette garde son pastel d'un jour à l'autre, et d'un écran à l'autre ; il ne veut rien dire (E3). */
export const pastelOfDish = (ref: string) => pastelStyle(pastelOf(Number(ref.split(':')[1])));

/** Sa fiche, ouverte sur la version que montre sa carte (R17). */
export const openDish = ({ ref, changes }: RecipeCard) => push({ name: 'dish', ref, ...(changes.length > 0 && { adapted: true }) });

/** Une rangée de recettes, qui défile de côté (R7, R22). `asked` : ce qu'elle demande, en tête de leurs catégories (R21). */
export const DishRow = ({ cards, asked }: { cards: readonly RecipeCard[]; asked: readonly Category[] }) => (
  <ul className={cx(styles.track, styles.dishes)}>
    {cards.slice(0, SHOWN).map((card) => (
      <DishCard key={card.ref} card={card} asked={asked} />
    ))}
  </ul>
);

function DishCard({ card, asked }: { card: RecipeCard; asked: readonly Category[] }) {
  const dish = useDish(card.ref);
  return (
    <li>
      <button
        type="button"
        className={styles.card}
        style={pastelOfDish(card.ref)}
        aria-label={spokenCard(card, asked)}
        onClick={() => openDish(card)}
      >
        <span className={styles.plate}>{dish && <DishPicture dish={dish} size={172} />}</span>
        <span className={styles.name}>{card.title}</span>
        <Facts card={card} />
        <CategoryTags card={card} asked={asked} white />
      </button>
    </li>
  );
}
