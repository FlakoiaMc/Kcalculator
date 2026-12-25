import { useMemo } from 'react';
import type { Food } from '../../core/types.ts';
import type { EntryView } from '../../db/journal.ts';
import type { Pastel } from '../kit/index.ts';
import { useLibrary } from '../library.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { MealPicture, pastelOf } from '../picture/MealPicture.tsx';
import { usePicture, useSeen } from '../picture/usePicture.ts';
import { picturedOf } from '../recipe/pictured.ts';
import styles from './FoodRow.module.css';

/** Un aliment garde son pastel d'un écran à l'autre, d'après son nom ; il ne veut rien dire (E3). */
export const pastelFor = (name: string): Pastel => pastelOf([...name].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0));

interface FoodThumbProps {
  name: string;
  /** D'où vient la fiche : son emballage, ou le nom de l'aliment chez TheMealDB. Sans elle, le nom seul. */
  food?: Pick<Food, 'source' | 'source_code' | 'image_url'> | undefined;
  big?: boolean | undefined;
}

/** L'image d'un aliment dans sa tuile (A19) : un emballage debout, entier ; sinon l'aliment détouré, ou son dessin. */
export function FoodThumb({ name, food, big }: FoodThumbProps) {
  const { tables } = useLibrary();
  const [place, seen] = useSeen<HTMLSpanElement>();
  const address = food?.image_url;
  const box = usePicture(address ? [address] : [], seen);
  const pictured = useMemo(() => ({ ...picturedOf(tables, name, food), image_url: null }), [tables, name, food?.source_code]);
  return (
    <span ref={place} className={styles.food}>
      {box ? <img className={styles.box} src={box} alt="" decoding="sync" /> : <FoodPicture food={pictured} size={big ? 64 : 46} />}
    </span>
  );
}

/** L'image d'un repas (J27), faite pour les cartes du journal, à la taille d'une petite tuile. */
export const MealThumb = ({ view: { entry, picture, lines } }: { view: EntryView }) => (
  <span className={styles.meal}>
    <MealPicture picture={picture} lines={lines} pastel={pastelOf(entry.id)} />
  </span>
);
