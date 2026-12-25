import { memo } from 'react';
import type { Category } from '../../../core/dish.ts';
import type { RecipeCard } from '../../../core/recipeSearch.ts';
import { useDish } from '../../library.ts';
import { CategoryTags } from '../CategoryTags.tsx';
import { DishPicture } from '../tab/DishPicture.tsx';
import { openDish, pastelOfDish } from '../tab/DishRow.tsx';
import { Facts } from '../tab/Facts.tsx';
import { spokenCard } from '../tab/words.ts';
import styles from './Results.module.css';
import { changesText } from './words.ts';

/** Une recette trouvée (R21), et ce que change sa version low FODMAP si c'est elle qui passe (R17). `asked` : les catégories des filtres. */
export const ResultCard = memo(function ResultCard({ card, asked }: { card: RecipeCard; asked: readonly Category[] }) {
  const dish = useDish(card.ref);
  const changes = changesText(card.changes);
  return (
    <li>
      <button
        type="button"
        className={styles.card}
        aria-label={[spokenCard(card, asked), ...(changes ? [changes] : [])].join(', ')}
        onClick={() => openDish(card)}
      >
        <span className={styles.tile} style={pastelOfDish(card.ref)}>
          {dish && <DishPicture dish={dish} size={128} />}
        </span>
        <span className={styles.name}>{card.title}</span>
        <Facts card={card} />
        {changes && <span className={styles.changes}>{changes}</span>}
        <CategoryTags card={card} asked={asked} />
      </button>
    </li>
  );
});
