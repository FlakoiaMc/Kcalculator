import type { ReactNode } from 'react';
import { fmtGrams, fmtKcal } from '../../core/format.ts';
import type { Hint } from '../../core/hints.ts';
import { Icon } from '../kit/index.ts';
import { useLibrary } from '../library.ts';
import { push, useNav } from '../nav.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { openResults } from '../recipes/choice.ts';
import { DishPicture } from '../recipes/tab/DishPicture.tsx';
import styles from './Analysis.module.css';
import { proposals } from './proposals.ts';

/** « Deux pistes pour la suite » (S23) : ce qui changerait, et la recette qui le fait ; à défaut, un aliment à chercher. */
export function HintsCard({ hints }: { hints: readonly Hint[] }) {
  const { dishes, letters, state, tables } = useLibrary();
  const day = useNav((state) => state.today);
  if (!hints.length) return null;
  const found = proposals(hints, dishes, day);
  // Pas encore lue sur l'iPhone, ou pas encore calculée : rien ne dit qu'aucune recette ne convient.
  const coming = !dishes.length && (state === 'loading' ? !tables : letters > 0);
  return (
    <section className={styles.hints}>
      <h2 className={styles.title}>{hints.length > 1 ? 'Deux pistes' : 'Une piste'} pour la suite</h2>
      <ul>
        {hints.map(({ key, text, food }, i) => {
          const dish = found[i];
          if (dish)
            return (
              <Way key={key} text={text} detail={`${dish.title}, ${fmtKcal(dish.card.kcal)}`} onPress={() => push({ name: 'dish', ref: dish.ref })}>
                <DishPicture dish={dish} size={58} />
              </Way>
            );
          return (
            <Way key={key} text={text} detail={coming ? '…' : `${food.name}, ${fmtGrams(food.grams)}`} onPress={() => openResults({}, food.name)}>
              {!coming && <FoodPicture food={food} size={46} />}
            </Way>
          );
        })}
      </ul>
    </section>
  );
}

function Way({ text, detail, onPress, children }: { text: string; detail: string; onPress: () => void; children: ReactNode }) {
  return (
    <li>
      <button type="button" className={styles.way} onClick={onPress}>
        <span className={styles.shot}>{children}</span>
        <span className={styles.says}>
          <strong>{text}</strong> <span>{detail}</span>
        </span>
        <Icon name="next" size={17} />
      </button>
    </li>
  );
}
