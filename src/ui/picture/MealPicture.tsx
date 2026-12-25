import { dishAddress } from '../../core/picture.ts';
import type { EntryView, LineView } from '../../db/journal.ts';
import { pastelStyle, type Pastel } from '../kit/Badge.tsx';
import { cx } from '../kit/cx.ts';
import { useDish } from '../library.ts';
import { usePhoto } from '../photo/usePhoto.ts';
import { FoodPicture } from './FoodPicture.tsx';
import styles from './Picture.module.css';
import { Package, Plate } from './Plate.tsx';
import { usePicture, useSeen } from './usePicture.ts';

const PASTELS: readonly Pastel[] = ['rose', 'peach', 'sage', 'butter', 'sky', 'lavender', 'hazelnut'];
/** Un repas garde son pastel d'un écran à l'autre ; il ne veut rien dire (E3). */
export const pastelOf = (id: number): Pastel => PASTELS[id % PASTELS.length]!;

type Shown = Pick<EntryView, 'picture' | 'lines'>;

/** L'image d'un repas : sa photo, sinon celle de sa recette, sinon son emballage. null : ses aliments ; undefined : pas encore. */
function useMealPicture({ picture: { photo, dish, pack } }: Shown, big: boolean, seen = true) {
  const own = usePhoto(photo);
  const recipe = useDish(own ? null : dish);
  const theirs = usePicture(!own && recipe?.photo ? [dishAddress(recipe.photo, big ? 'medium' : 'small')] : [], seen);
  const box = usePicture(!own && !theirs && pack ? [pack] : [], seen);
  const plate = own || theirs;
  if (plate) return { plate };
  if (box) return { box };
  return (photo && own === undefined) || recipe === undefined || theirs === undefined || box === undefined ? undefined : null;
}

const heaviest = (lines: readonly LineView[]) => lines.toSorted((a, b) => (b.amounts.kcal ?? 0) - (a.amounts.kcal ?? 0)).slice(0, 2);

/** La vignette d'un repas, sur son pastel ; elle remplit sa place. Muette pour VoiceOver : le nom est à côté. */
export function MealPicture({ pastel, dimmed, ...view }: Shown & { pastel: Pastel; dimmed?: boolean }) {
  const [tile, seen] = useSeen<HTMLSpanElement>();
  const found = useMealPicture(view, false, seen);
  return (
    <span ref={tile} className={cx(styles.tile, dimmed && styles.dimmed)} style={pastelStyle(pastel)} aria-hidden="true">
      {found?.plate && <Plate url={found.plate} size={74} />}
      {found?.box && <img className={styles.face} src={found.box} alt="" decoding="sync" />}
      {found === null && <Foods lines={view.lines} sizes={[52, 38]} alone={60} />}
    </span>
  );
}

/** La même, en tête de la fiche du repas : à donner à Fiche. */
export function MealStage(view: Shown) {
  const found = useMealPicture(view, true);
  if (found?.plate) return <Plate url={found.plate} size={296} stage />;
  if (found?.box) return <Package url={found.box} />;
  return found === null ? (
    <span className={styles.table}>
      <Foods lines={view.lines} sizes={[168, 124]} alone={190} />
    </span>
  ) : null;
}

/** Ses deux aliments les plus caloriques, le second devant (J27). */
function Foods({ lines, sizes: [first, second], alone }: { lines: readonly LineView[]; sizes: [number, number]; alone: number }) {
  const foods = heaviest(lines);
  if (!foods.length) return <FoodPicture food={{ name: '' }} size={alone} />;
  return (
    <span className={cx(foods.length > 1 && styles.pair)}>
      {foods.map((food, i) => (
        <FoodPicture key={food.id} food={food} size={foods.length === 1 ? alone : i ? second : first} />
      ))}
    </span>
  );
}
