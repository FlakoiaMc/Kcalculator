import { trackSpending } from '../ai/client.ts';

/** Tient le compte de ce que Claude coûte (I19), à partir de chaque réponse. */
export function startSpending(): void {
  trackSpending(() => {});
}
