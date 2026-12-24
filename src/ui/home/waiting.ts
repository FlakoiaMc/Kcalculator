import { aiMessage, AiError } from '../../ai/client.ts';
import type { AnalysisView } from '../../db/analysis.ts';

const OFFLINE = aiMessage(new AiError('offline'));

/** Où en est une analyse, en peu de mots. `online` ne suffit pas : un réseau sans débit laisse une erreur derrière lui. */
export function waitingText(analysis: Pick<AnalysisView, 'state' | 'error'> | null, online: boolean): string {
  switch (analysis?.state) {
    case 'waiting':
      if (!online || analysis.error === OFFLINE) return 'En attente du réseau';
      return analysis.error ? 'Claude ne répond pas, nouvel essai bientôt' : 'Analyse en cours';
    case 'running':
    case 'answered':
      return 'Analyse en cours';
    case 'failed':
      return 'Analyse ratée';
    default: // « Saisir à la main », sans aucune ligne encore
      return 'À compléter';
  }
}
