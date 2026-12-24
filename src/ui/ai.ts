import { hasKey } from '../ai/key.ts';
import { goTab, openSheet } from './nav.ts';

/** Sans clé, le dit et mène à Réglages : rien n'est mis en attente. Rend vrai si l'appel peut partir. */
export function needsKey(): boolean {
  if (hasKey()) return true;
  openSheet({
    name: 'confirm',
    title: 'Ajoute ta clé pour analyser une photo ou une phrase.',
    action: 'Ouvrir Réglages',
    run: () => goTab('settings'),
  });
  return false;
}
