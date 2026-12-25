import type { Family } from '../../core/family.ts';
import { pick, type Hint, type HintCard } from '../../core/hints.ts';
import { ofTheDay } from '../../core/suggestions.ts';
import type { ShelfDish } from '../library.ts';

interface Card extends HintCard {
  dish: ShelfDish;
}

/** La table lui donne la fiche du pruneau, faute de mieux : un assaisonnement, pas une portion de fruit. */
const SEASONING = 'tamarin';

/** Ce qu'une piste lit d'une recette (S23). Un aliment sans poids connu y est, mais n'apporte rien : il compte pour un gramme. */
export function hintCard(dish: ShelfDish): Card {
  const grams: Partial<Record<Family, number>> = {};
  for (const { family, grams: weight, ingredient } of dish.lines) {
    if (!family || (family === 'fruit' && ingredient?.base === SEASONING)) continue;
    grams[family] = (grams[family] ?? 0) + (weight ?? 1);
  }
  return { dish, kind: dish.kind, kcal: dish.card.kcal, categories: dish.categories, grams };
}

/** La recette de chaque piste, jamais deux fois la même, une autre chaque jour (R22). null : aucune ne convient, la piste propose son aliment. */
export function proposals(hints: readonly Hint[], dishes: readonly ShelfDish[], day: string): (ShelfDish | null)[] {
  const cards = ofTheDay(dishes, day).map(hintCard);
  let taken: Card | null = null;
  return hints.map((hint) => {
    const found: Card | null = pick(cards, hint, taken);
    taken = found ?? taken;
    return found?.dish ?? null;
  });
}
