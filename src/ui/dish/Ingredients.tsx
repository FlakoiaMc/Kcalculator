import { fmt, plural } from '../../core/format.ts';
import { IconButton, Tag } from '../kit/index.ts';
import type { ShelfDish } from '../library.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import styles from './Dish.module.css';
import { cookText, nextPortions, rowsOf, type Shown } from './shown.ts';

interface IngredientsProps {
  dish: ShelfDish;
  shown: Shown;
  /** Combien on cuisine. */
  portions: number;
  onPortions: (portions: number) => void;
}

/** Ce qu'il faut peser, cru, pour les portions qu'on cuisine (R11). Dans la version low FODMAP, ce qui change est en tête (R17). */
export function Ingredients({ dish, shown, portions, onPortions }: IngredientsProps) {
  const button = (label: string, icon: 'minus' | 'plus', direction: 1 | -1) => {
    const next = nextPortions(portions, direction);
    return <IconButton label={label} icon={icon} tone="fill" disabled={next === null} onPress={() => next !== null && onPortions(next)} />;
  };
  return (
    <ul className={styles.ingredients} aria-label="Ingrédients">
      <li className={styles.portions}>
        <p aria-live="polite">
          Pour {fmt(portions, 2)} {plural(portions, 'portion')}
        </p>
        <span>
          {button('Une portion de moins', 'minus', -1)}
          {button('Une portion de plus', 'plus', 1)}
        </span>
      </li>
      {rowsOf(dish, shown).map(({ key, before, name, raw }, i) => (
        <li key={i}>
          <span className={before === undefined ? undefined : styles.gone}>
            <FoodPicture food={{ name: before ?? name ?? '', key }} size={38} />
          </span>
          <div className={styles.food}>
            {before === undefined ? (
              <span>{name}</span>
            ) : (
              <span>
                <s>{before}</s>
                <span>
                  <span className={styles.hidden}>remplacé par </span>
                  {name ?? 'Rien à la place'}
                </span>
              </span>
            )}
            {before === undefined ? <b>{cookText(raw, portions)}</b> : <Tag tone="sage">{name ? cookText(raw, portions) : 'retiré'}</Tag>}
          </div>
        </li>
      ))}
    </ul>
  );
}
