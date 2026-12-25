import { starDish } from '../../dish/log.ts';
import { IconButton } from '../../kit/index.ts';
import type { ShelfDish } from '../../library.ts';
import { CategoryTags } from '../CategoryTags.tsx';
import { DishPicture } from './DishPicture.tsx';
import { openDish, pastelOfDish } from './DishRow.tsx';
import { Facts } from './Facts.tsx';
import styles from './Tab.module.css';
import { spokenCard } from './words.ts';

/** Une recette de « Mes recettes » : son image, ce que vaut une part, et son étoile, qui se touche sur place. */
export function MineCard({ dish, starred }: { dish: ShelfDish; starred: boolean }) {
  const { ref, card } = dish;
  return (
    <li className={styles.recipe}>
      <button type="button" className={styles.press} aria-label={spokenCard(card)} onClick={() => openDish(card)}>
        <span className={styles.thumb} style={pastelOfDish(ref)}>
          <DishPicture dish={dish} size={74} />
        </span>
        <span className={styles.body}>
          <span className={styles.name}>{card.title}</span>
          <Facts card={card} />
          <CategoryTags card={card} />
        </span>
      </button>
      <IconButton
        label={`${starred ? 'Retirer des favoris' : 'Mettre en favori'} : ${card.title}`}
        icon={starred ? 'starred' : 'star'}
        onPress={() => void starDish(dish, !starred).catch(() => {})} // write() a déjà montré l'erreur
      />
    </li>
  );
}
