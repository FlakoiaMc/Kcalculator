import { deleteFood } from '../../db/foods.ts';
import { writeFoods } from '../foods.ts';
import { openSheet, push, type MenuAction } from '../nav.ts';

/** Le menu d'une fiche personnelle (A12). Les autres ne se modifient pas : elles se corrigent (P6). */
export const foodMenu = ({ id, name }: { id: number; name: string }): MenuAction[] => [
  { label: 'Modifier la fiche', icon: 'edit', run: () => push({ name: 'food', foodId: id }) },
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
