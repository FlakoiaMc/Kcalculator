import { dayOf } from '../core/day.ts';
import { FloatingButton } from './kit/index.ts';
import { openSheet, sectionNow, setDay, useNav } from './nav.ts';

/** Le +, sur chaque onglet, pour la section du moment (J31). L'accueil note au jour affiché ; ailleurs aucun jour ne se voit : aujourd'hui. */
export function AddButton() {
  const add = () => {
    if (useNav.getState().tab !== 'home') setDay(dayOf(new Date()));
    openSheet({ name: 'add', section: sectionNow() });
  };
  return <FloatingButton label="Ajouter" onPress={add} />;
}
