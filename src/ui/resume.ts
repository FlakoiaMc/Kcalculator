import { queueAtRest, runAnalyses } from '../ai/queue.ts';
import { recoverAnalyses } from '../db/analysis.ts';
import { completePending } from '../off/lookup.ts';
import { showError } from './errors.ts';
import { currentDb, refresh } from './live.ts';

/** Des entrées reviennent, par « Annuler » (J15) ou par un import (D7) : ce qui y attendait repart sans quitter l'appli. */
export function resumePending(): void {
  void completePending();
  void freeAnalyses().then(runAnalyses, showError);
}

const LATER = '9999-12-31T00:00:00.000Z';

/**
 * Une analyse rendue « running » n'a plus d'appel si la file est au repos : elle redevient « waiting ». Si la file travaille,
 * l'appel court peut-être encore, et sa réponse la remplira : on attend sa fin, sans en faire partir un second.
 */
export async function freeAnalyses(): Promise<void> {
  await queueAtRest();
  await recoverAnalyses(currentDb(), LATER);
  refresh();
}
