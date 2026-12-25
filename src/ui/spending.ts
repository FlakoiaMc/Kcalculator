import { trackSpending, type Spent } from '../ai/client.ts';
import { dayOf } from '../core/day.ts';
import { recordCall } from '../db/spending.ts';
import { currentDb, refresh } from './live.ts';

/** Tient le compte de ce que Claude coûte (I19), à partir de chaque réponse. L'analyse ne l'attend pas. */
export function startSpending(): void {
  trackSpending((spent) => void keep(spent));
}

/** Sans write() : un compte manqué ne mérite pas le panneau d'erreur au milieu d'une analyse. */
async function keep(spent: Spent): Promise<void> {
  const now = new Date();
  try {
    await recordCall(currentDb(), { ...spent, day: dayOf(now), at: now.toISOString() });
    refresh();
  } catch {
    // La facture d'Anthropic fait foi.
  }
}
