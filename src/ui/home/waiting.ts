import { aiMessage, AiError } from '../../ai/client.ts';
import type { AnalysisView } from '../../db/analysis.ts';

const OFFLINE = aiMessage(new AiError('offline'));
const [READING, LOOKING, CHECKING] = ['Analyse en cours', 'Claude regarde la photo…', 'Claude vérifie…'];

type Progress = Pick<AnalysisView, 'state' | 'error'> & Partial<Pick<AnalysisView, 'kind' | 'checking'>>;

/** Où en est une analyse, en peu de mots. `online` ne suffit pas : un réseau sans débit laisse une erreur derrière lui. */
export function waitingText(analysis: Progress | null, online: boolean): string {
  const working = analysis?.kind !== 'photo' ? READING : analysis.checking ? CHECKING : LOOKING;
  switch (analysis?.state) {
    case 'waiting':
      if (!online || analysis.error === OFFLINE) return 'En attente du réseau';
      return analysis.error ? 'Claude ne répond pas, nouvel essai bientôt' : working;
    case 'answered': // sans réseau entre ses deux lectures, une photo attend ici (I18)
      return analysis.error === OFFLINE ? 'En attente du réseau' : working;
    case 'running':
      return working;
    case 'failed':
      return 'Analyse ratée';
    default: // « Saisir à la main », sans aucune ligne encore
      return 'À compléter';
  }
}

/** Claude y travaille en ce moment : la carte tourne. */
export const isWorking = (text: string): boolean => [READING, LOOKING, CHECKING].includes(text);
