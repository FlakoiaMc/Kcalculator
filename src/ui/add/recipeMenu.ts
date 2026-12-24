import { setFavorite, type RecipeItem } from '../../db/recipes.ts';
import { write } from '../live.ts';
import { push, type MenuAction } from '../nav.ts';

/** Le menu d'une recette, dans la recherche : l'étoile (R6), et la recette elle-même. */
export const recipeMenu = ({ id, is_favorite }: RecipeItem): MenuAction[] => [
  {
    label: is_favorite ? 'Retirer des favoris' : 'Mettre en favori',
    icon: is_favorite ? 'starred' : 'star',
    run: () => void write((db) => setFavorite(db, { recipeId: id }, !is_favorite)).catch(() => {}), // write() a déjà montré l'erreur
  },
  { label: 'Modifier la recette', icon: 'edit', run: () => push({ name: 'recipe', recipeId: id }) },
];
