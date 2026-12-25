import { memo } from 'react';
import type { Category, DishLine } from '../../core/dish.ts';
import type { RecipeCard } from '../../core/recipeSearch.ts';
import type { Feasible } from '../../core/stock.ts';
import { cx } from '../kit/index.ts';
import type { ShelfDish } from '../library.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { CategoryTags } from '../recipes/CategoryTags.tsx';
import { DishPicture } from '../recipes/tab/DishPicture.tsx';
import { openDish, pastelOfDish } from '../recipes/tab/DishRow.tsx';
import { Facts } from '../recipes/tab/Facts.tsx';
import { changesText } from '../recipes/results/words.ts';
import { spokenCard } from '../recipes/tab/words.ts';
import styles from './Fridge.module.css';

/** Un plat à proposer, sous la version que montre sa carte (R17). */
export interface Candidate {
  card: RecipeCard;
  dish: ShelfDish;
  lines: readonly DishLine[];
}

/** Au-delà, ils prendraient deux lignes : le nom de ce qui manque compte plus. */
const MOST = 4;
const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const listed = (lines: readonly DishLine[]) => lines.map(({ name }) => small(name)).join(', ');

/** Une recette faisable (F6) : ce qui vient du frigo, ce que donnent les placards, ou ce qui manque. `asked` : les catégories des filtres (R21). */
export const FeasibleCard = memo(function FeasibleCard({ found, asked }: { found: Feasible<Candidate>; asked: readonly Category[] }) {
  const { item: { card, dish }, fridge, cupboard, missing } = found;
  const rest = missing.length ? `Manque : ${listed(missing)}` : cupboard.length ? `+ ${cupboard.length} du placard` : '';
  const changes = changesText(card.changes);
  const spoken = [spokenCard(card, asked), ...(changes ? [changes] : []), ...(fridge.length ? [`avec ${listed(fridge)}`] : []), ...(rest ? [rest.replace('+ ', '')] : [])];
  return (
    <li className={styles.dish}>
      <button type="button" className={styles.press} aria-label={spoken.join(', ')} onClick={() => openDish(card)}>
        <span className={styles.plate} style={pastelOfDish(card.ref)}>
          <DishPicture dish={dish} size={90} />
        </span>
        <span className={styles.body}>
          <span className={styles.name}>{card.title}</span>
          <Facts card={card} />
          {changes && <span className={styles.changes}>{changes}</span>}
          <CategoryTags card={card} asked={asked} />
          <span className={styles.has}>
            {fridge.slice(0, MOST).map((line) => (
              <Token key={line.name} line={line} />
            ))}
            {missing.map((line) => (
              <Token key={line.name} line={line} missing />
            ))}
            {rest && <span className={cx(missing.length > 0 && styles.buy)}>{rest}</span>}
          </span>
        </span>
      </button>
    </li>
  );
});

const Token = ({ line: { name, ingredient }, missing }: { line: DishLine; missing?: boolean }) => (
  <span className={cx(styles.token, missing && styles.missing)}>
    <FoodPicture food={{ name, key: ingredient?.key ?? null }} size={22} />
  </span>
);
