import type { EntryView } from '../../db/journal.ts';
import { saveAsRecipe } from '../journal.ts';
import { openSheet, type MenuAction } from '../nav.ts';

/**
 * « Copier vers… » pour une entrée, un repas ou un jour (J22). Vide si tout attend son analyse ; sinon les entrées en
 * attente partent avec les autres, pour que l'annonce dise qu'elles restent (I16).
 */
export function copyMenu(entries: readonly EntryView[], title: string): MenuAction[] {
  if (!entries.some(({ lines }) => lines.length)) return [];
  const entryIds = entries.map(({ entry }) => entry.id);
  return [{ label: 'Copier vers…', icon: 'copy', run: () => openSheet({ name: 'copy', entryIds, title }) }];
}

/** Ce qu'une entrée notée permet de réutiliser, sur sa carte et sur son écran. */
export const entryMenu = (view: EntryView): MenuAction[] => [
  ...copyMenu([view], view.title),
  {
    label: 'Enregistrer comme recette',
    icon: 'recipe',
    run: () => void saveAsRecipe(view.entry.id, view.title).catch(() => {}), // write() a déjà montré l'erreur
  },
];
