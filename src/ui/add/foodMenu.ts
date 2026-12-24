import type { FoodSource } from '../../core/types.ts';
import { deleteFood } from '../../db/foods.ts';
import { writeFoods } from '../foods.ts';
import { openSheet, push, type MenuAction } from '../nav.ts';

interface Listed {
  id: number;
  name: string;
  source: FoodSource;
}

/**
 * Le menu d'une fiche : personnelle, elle se modifie et se supprime (A12) ; les autres se corrigent (P6).
 * `lineId` : la ligne d'où l'on vient, seule à relire la fiche.
 */
export function foodMenu({ id, name, source }: Listed, lineId?: number): MenuAction[] {
  const open = () => push({ name: 'food', foodId: id, ...(lineId !== undefined && { lineId }) });
  if (source !== 'personal') return [{ label: 'Corriger la fiche', icon: 'edit', run: open }];
  return [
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
