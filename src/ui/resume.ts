import { runAnalyses, workQueue, type Tools } from '../ai/queue.ts';
import { recoverAnalyses } from '../db/analysis.ts';
import { completePending } from '../off/lookup.ts';
import { showError } from './errors.ts';
import { currentDb, refresh } from './live.ts';

/** Des entrées reviennent, par « Annuler » (J15) ou par un import (D7) : ce qui y attendait repart sans quitter l'appli. */
export function resumePending(): void {
  void completePending();
  void freeAnalyses().then(runAnalyses, showError);
}

const FREED = 'plus aucun appel en cours';
const LATER = '9999-12-31T00:00:00.000Z';

/**
 * Une analyse rendue « running » n'a plus d'appel si la file est au repos : elle redevient « waiting ». Si la file travaille,
 * l'appel court peut-être encore, et sa réponse la remplira : on attend son tour, sans en faire partir un second.
 */
export async function freeAnalyses(): Promise<void> {
  for (;;) {
    let idle = false;
    // La file n'appelle `foods` qu'au début d'un passage : elle est alors à nous, et aucun autre passage ne démarre.
    const probe = {
      foods: async () => {
        idle = true;
        await recoverAnalyses(currentDb(), LATER);
        throw new Error(FREED);
      },
    } as unknown as Tools;
    await workQueue(probe).catch((error: Error) => {
      if (error.message !== FREED) throw error;
    });
    if (idle) return refresh();
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
