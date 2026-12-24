import { dayOf } from '../core/day.ts';
import { FloatingButton } from './kit/index.ts';
import { openSheet, setDay, useNav } from './nav.ts';

/** Le +, sur chaque onglet. L'accueil note au jour affiché (J6) ; ailleurs aucun jour ne se voit, c'est donc aujourd'hui. */
export function AddButton() {
  const add = () => {
    if (useNav.getState().tab !== 'home') setDay(dayOf(new Date()));
    openSheet({ name: 'add' });
  };
  return <FloatingButton label="Ajouter" onPress={add} />;
}
