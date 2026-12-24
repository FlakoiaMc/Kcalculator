import { runAnalyses } from '../../ai/queue.ts';
import type { Entry } from '../../core/types.ts';
import { cancelAnalysis, retryAnalysis, type AnalysisView } from '../../db/analysis.ts';
import { needsKey } from '../ai.ts';
import { waitingText } from '../home/waiting.ts';
import { Button, Card } from '../kit/index.ts';
import { write } from '../live.ts';
import { openSheet } from '../nav.ts';
import styles from './Entry.module.css';
import { useOnline } from './online.ts';
import { Photo } from './Photo.tsx';

const OPEN = ['waiting', 'running', 'answered'];
export const isOpen = (analysis: AnalysisView | null): boolean => analysis !== null && OPEN.includes(analysis.state);

/** Où en est une analyse qui n'est pas finie. */
export function useProgressText(analysis: AnalysisView | null): string {
  return waitingText(analysis, useOnline());
}

/** Une entrée encore sans ligne (I12) : où en est l'analyse, ce qui a été envoyé, et comment s'en passer. */
export function Pending({ entry, analysis }: { entry: Entry; analysis: AnalysisView | null }) {
  const progress = useProgressText(analysis);
  const open = isOpen(analysis);
  const status = open ? progress : analysis?.state === 'failed' ? analysis.error || "L'analyse n'a pas abouti." : 'Rien noté.';

  const retry = async () => {
    if (!needsKey()) return;
    await write((db) => retryAnalysis(db, entry.id));
    runAnalyses();
  };
  const byHand = () => {
    if (open) void write((db) => cancelAnalysis(db, entry.id));
    openSheet({ name: 'add', entryId: entry.id }); // dans le geste, pour le clavier
  };
  return (
    <>
      <Card>
        <div className={styles.pending}>
          {entry.photo_file && <Photo name={entry.photo_file} />}
          {analysis?.text && analysis.text !== entry.name && <p className={styles.sent}>{analysis.text}</p>}
          <p role="status" className={styles.state}>
            {status}
          </p>
          {open && analysis?.error && <p className={styles.note}>{analysis.error}</p>}
        </div>
      </Card>
      {analysis && !open && (
        <Button tone="primary" wide icon="again" onPress={() => void retry()}>
          Reprendre
        </Button>
      )}
      <Button wide icon="edit" onPress={byHand}>
        Saisir à la main
      </Button>
    </>
  );
}
