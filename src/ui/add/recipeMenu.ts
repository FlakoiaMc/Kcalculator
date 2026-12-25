import type { EntryView } from '../../db/journal.ts';
import { entryMenu } from '../copy/menu.ts';
import { ownId, starDish } from '../dish/log.ts';
import type { ShelfDish } from '../library.ts';
import { addLayer, openSheet, push, type MenuAction } from '../nav.ts';

/** Sa fiche, d'où elle se note dans la section choisie en tête de la feuille (J31). */
export function openDish({ ref }: Pick<ShelfDish, 'ref'>): void {
  const section = addLayer()?.sheet.section;
  push({ name: 'dish', ref, ...(section && { section }) });
}

const starAction = (dish: ShelfDish, starred: boolean): MenuAction => ({
  label: starred ? 'Retirer des favoris' : 'Mettre en favori',
  icon: starred ? 'starred' : 'star',
  run: () => void starDish(dish, !starred).catch(() => {}), // write() a déjà montré l'erreur
});

/** Le menu d'une recette : l'étoile (R6) ; une des miennes se note aussi à la portion ou au poids servi (R2, R3), et se modifie. */
export function recipeMenu(dish: ShelfDish, starred: boolean): MenuAction[] {
  const recipeId = ownId(dish);
  if (recipeId === null) return [starAction(dish, starred)];
  const portion = () => {
    const entryId = addLayer()?.sheet.entryId; // née depuis que la rangée s'affiche, peut-être
    openSheet({ name: 'portion', recipeId, ...(entryId && { entryId }) });
  };
  return [
    starAction(dish, starred),
    { label: 'Choisir ma part', icon: 'people', run: portion },
    { label: 'Modifier la recette', icon: 'edit', run: () => push({ name: 'recipe', recipeId }) },
  ];
}

/** Celui d'un repas de « Récents » : d'une recette, le sien et sa fiche ; sinon, ce qu'une entrée notée permet. */
export const mealMenu = (view: EntryView, dish: ShelfDish | undefined, starred: boolean): MenuAction[] =>
  dish ? [...recipeMenu(dish, starred), { label: 'Voir la recette', icon: 'recipe', run: () => openDish(dish) }] : entryMenu(view);
