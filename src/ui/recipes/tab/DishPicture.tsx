import { dishAddress } from '../../../core/picture.ts';
import type { ShelfDish } from '../../library.ts';
import { usePhoto } from '../../photo/usePhoto.ts';
import { FoodPicture } from '../../picture/FoodPicture.tsx';
import { Plate } from '../../picture/Plate.tsx';
import { usePicture, useSeen } from '../../picture/usePicture.ts';
import styles from './Tab.module.css';

/**
 * L'image d'une recette : ma photo, sinon l'assiette de la bibliothèque (R13, J27). null : ses aliments ; undefined : pas encore. `seen` : false
 * tant que sa place est hors de l'écran (useSeen).
 */
export function useDishPicture({ photo, photo_file }: ShelfDish, size: 'small' | 'medium' = 'small', seen = true): string | null | undefined {
  const mine = usePhoto(photo_file);
  const plate = usePicture(photo ? [dishAddress(photo, size)] : [], seen);
  return photo_file && mine !== null ? mine : plate;
}

/** Ses deux aliments les plus caloriques, à la place d'une photo (J27). */
export const heaviest = ({ lines }: ShelfDish) => lines.toSorted((a, b) => (b.amounts.kcal ?? 0) - (a.amounts.kcal ?? 0)).slice(0, 2);

/** L'assiette d'une recette, `size` px de diamètre. */
export function DishPicture({ dish, size }: { dish: ShelfDish; size: number }) {
  const [place, seen] = useSeen<HTMLSpanElement>();
  const url = useDishPicture(dish, 'small', seen);
  const foods = url === null ? heaviest(dish) : [];
  // Dans une vignette, ils prennent toute la place ; sur une grande carte, ils tiendraient mal dans le coin.
  const [first, second, alone] = size < 100 ? [0.68, 0.5, 0.8] : [0.52, 0.4, 0.66];
  return (
    <Plate ref={place} url={url} size={size}>
      <span className={styles.pair}>
        {foods.map(({ name, ingredient }, i) => (
          <FoodPicture key={i} food={{ name, key: ingredient?.key ?? null }} size={size * (foods.length === 1 ? alone : i ? second : first)} />
        ))}
      </span>
    </Plate>
  );
}
