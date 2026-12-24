import type { FoodSource } from '../../core/types.ts';
import { deleteFood } from '../../db/foods.ts';
import { setFavorite } from '../../db/recipes.ts';
import { writeFoods } from '../foods.ts';
import { openSheet, push, type MenuAction } from '../nav.ts';

interface Listed {
  id: number;
  name: string;
  source: FoodSource;
  is_favorite: 0 | 1;
}

/** L'étoile (R6). La recherche suit : le favori passe en tête de « Déjà utilisés ». */
export function favoriteAction({ id, is_favorite }: Pick<Listed, 'id' | 'is_favorite'>): MenuAction {
  const run = () => void writeFoods((db) => setFavorite(db, { foodId: id }, !is_favorite)).catch(() => {}); // write() a déjà montré l'erreur
  return is_favorite
    ? { label: 'Retirer des favoris', icon: 'starred', run }
    : { label: 'Mettre en favori', icon: 'star', run };
}

/**
 * Le menu d'une fiche : personnelle, elle se modifie et se supprime (A12) ; les autres se corrigent (P6).
 * `lineId` : la ligne d'où l'on vient, seule à relire la fiche. L'étoile, elle, est au menu d'un résultat.
 */
export function foodMenu(food: Listed, lineId?: number): MenuAction[] {
  const { id, name, source } = food;
  const star = lineId === undefined ? [favoriteAction(food)] : [];
  const open = () => push({ name: 'food', foodId: id, ...(lineId !== undefined && { lineId }) });
  if (source !== 'personal') return [...star, { label: 'Corriger la fiche', icon: 'edit', run: open }];
  return [
    ...star,
    { label: 'Modifier la fiche', icon: 'edit', run: open },
    {
      label: 'Supprimer la fiche',
      icon: 'trash',
      run: () =>
        openSheet({
          name: 'confirm',
          title: `Supprimer la fiche « ${name} » ?`,
          text: 'Les repas déjà notés gardent leurs valeurs.',
          action: 'Supprimer',
          run: () => void writeFoods((db) => deleteFood(db, id)),
        }),
    },
  ];
}
