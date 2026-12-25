import type { ShelfDish } from '../library.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { Plate } from '../picture/Plate.tsx';
import { heaviest, useDishPicture } from '../recipes/tab/DishPicture.tsx';
import styles from './Dish.module.css';

/** En tête de la fiche. `size` : le diamètre de l'assiette. */
export function DishStage({ dish, size }: { dish: ShelfDish; size: number }) {
  const url = useDishPicture(dish, 'medium');
  if (url) return <Plate url={url} size={size} stage />;
  if (url === undefined) return null;
  const foods = heaviest(dish);
  return (
    <span className={styles.table} aria-hidden="true">
      {foods.map(({ name, ingredient }, i) => (
        <FoodPicture key={i} food={{ name, key: ingredient?.key ?? null }} size={size * (foods.length === 1 ? 0.62 : i ? 0.4 : 0.55)} />
      ))}
    </span>
  );
}

/** Dans la barre, une fois l'image défilée. */
export function DishThumb({ dish }: { dish: ShelfDish }) {
  const url = useDishPicture(dish);
  const [food] = heaviest(dish);
  if (url || !food) return <Plate url={url} size={38} />;
  return <FoodPicture food={{ name: food.name, key: food.ingredient?.key ?? null }} size={38} />;
}
