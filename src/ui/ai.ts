import { hasKey, useHasKey } from '../ai/key.ts';
import { AI_USE, aiUseFrom, type AiUse } from '../ai/options.ts';
import { readState } from '../db/state.ts';
import { useOnline } from './entry/online.ts';
import { useLive } from './live.ts';
import { goTab, openSheet } from './nav.ts';

/** Ce que Claude ferait. Une phrase décrite n'y est pas : sans clé, l'appli la lit elle-même (A16). */
const JOBS = { photo: 'analyser une photo', text: 'reprendre cette phrase', correction: "corriger d'une phrase", detail: 'détailler un plat' };

/** Sans clé, le dit et mène à Réglages : rien n'est mis en attente. Rend vrai si l'appel peut partir. */
export function needsKey(job: keyof typeof JOBS = 'photo'): boolean {
  if (hasKey()) return true;
  openSheet({
    name: 'confirm',
    title: `Ajoute ta clé pour ${JOBS[job]}.`,
    action: 'Ouvrir Réglages',
    run: () => goTab('settings'),
  });
  return false;
}

/** Qui lit une phrase (I17) : Claude si `on`, sinon l'appli (A16). `missing` : ce qui empêche Claude, vide si rien. */
export function useAiText(): { on: boolean; missing: string } {
  const stored = useLive((db) => readState<Partial<AiUse>>(db, AI_USE), []);
  const [key, online] = [useHasKey(), useOnline()];
  const missing = !key ? "Sans clé Claude, l'appli lit la phrase elle-même." : online ? '' : "Sans réseau, l'appli lit la phrase elle-même.";
  return { on: !missing && aiUseFrom(stored).text, missing };
}
