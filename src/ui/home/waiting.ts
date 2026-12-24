import type { AnalysisView } from '../../db/analysis.ts';

/** Où en est une analyse, en trois mots. `online` ne suffit pas : un réseau sans débit laisse une erreur derrière lui. */
export function waitingText(analysis: Pick<AnalysisView, 'state' | 'error'> | null, online: boolean): string {
  switch (analysis?.state) {
    case 'waiting':
      return online && !analysis.error ? 'Analyse en cours' : 'En attente du réseau';
    case 'running':
    case 'answered':
      return 'Analyse en cours';
    case 'failed':
      return 'Analyse ratée';
    default: // « Saisir à la main », sans aucune ligne encore
      return 'À compléter';
  }
}
