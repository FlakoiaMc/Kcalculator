import { CATEGORY_LABELS } from '../../core/categories.ts';
import type { Category } from '../../core/dish.ts';
import { shownCategories, type RecipeCard } from '../../core/recipeSearch.ts';
import { Tag, type Pastel } from '../kit/index.ts';
import styles from './Recipes.module.css';

/** Le pastel de chaque catégorie (partie 6). « adapted » : Low FODMAP adaptée, jamais « Low FODMAP » (R17). */
export const CATEGORY_TONES: Record<Category | 'adapted', Pastel> = {
  ...{ protein: 'rose', fiber: 'lavender', light: 'butter', vegetarian: 'lavender', fish: 'sky', mediterranean: 'sky' },
  ...{ low_fodmap: 'sage', in_season: 'peach', quick: 'peach', dessert: 'butter', adapted: 'sage' },
};
export const categoryName = (category: Category | 'adapted'): string => (category === 'adapted' ? 'Low FODMAP adaptée' : CATEGORY_LABELS[category]);

/** Sous un plat proposé : deux catégories au plus, celle du filtre d'abord (R21). `white` : posées sur un pastel. */
export function CategoryTags({ card, asked = [], white }: { card: RecipeCard; asked?: readonly Category[]; white?: boolean }) {
  const shown = shownCategories(card, asked);
  if (!shown.length) return null;
  return (
    <span className={styles.tags} data-white={white || undefined}>
      {shown.map((category) => (
        <Tag key={category} tone={CATEGORY_TONES[category]} small>
          {categoryName(category)}
        </Tag>
      ))}
    </span>
  );
}
