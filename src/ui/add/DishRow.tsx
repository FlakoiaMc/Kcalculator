import { plural } from '../../core/format.ts';
import type { ShelfDish } from '../library.ts';
import { ownId } from '../dish/log.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { pastelOf } from '../picture/MealPicture.tsx';
import { DishPicture } from '../recipes/tab/DishPicture.tsx';
import { addDishAndStay } from './add.ts';
import { partKcal, partOf, partText } from './dishes.ts';
import { FoodRow } from './FoodRow.tsx';
import styles from './FoodRow.module.css';
import { openDish, recipeMenu } from './recipeMenu.ts';

interface DishRowProps {
  dish: ShelfDish;
  /** « Low FODMAP strict » : sa version adaptée, si elle en a une (R17). */
  strict: boolean;
  starred: boolean;
  big?: boolean;
}

/**
 * Une recette, la mienne ou de la bibliothèque : le + en note une part, aliment par aliment ; la toucher ouvre sa fiche (A18). En grand, ses quatre
 * aliments les plus lourds se voient. Celles de la bibliothèque ont leur étoile sur leur fiche, comme sur la maquette.
 */
export function DishRow({ dish, strict, starred, big = false }: DishRowProps) {
  const part = partOf(dish, strict);
  const count = `${part.count} ${plural(part.count, 'aliment')}`;
  const foods = (
    <span className={styles.foods}>
      <span aria-hidden="true">
        {part.pictured.map(({ name, ingredient }, i) => (
          <span key={i}>
            <FoodPicture food={{ name, key: ingredient?.key ?? null }} size={20} />
          </span>
        ))}
      </span>
      <span> {count}</span>
    </span>
  );
  return (
    <FoodRow
      name={dish.title}
      whole
      picture={<DishPicture dish={dish} size={big ? 78 : 48} />}
      pastel={pastelOf(Number(dish.ref.split(':')[1]))}
      quantity={partText(part)}
      kcal={partKcal(part)}
      {...(big ? { big, foot: foods } : { brand: count })}
      onPress={() => openDish(dish)}
      onAdd={() => void addDishAndStay(dish, part.adapted)}
      {...((!big || ownId(dish) !== null) && { menu: recipeMenu(dish, starred) })}
    />
  );
}
