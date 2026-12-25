import { useState } from 'react';
import { runAnalyses } from '../../ai/queue.ts';
import { diffLines, type Change } from '../../core/diff.ts';
import type { FoodUnit } from '../../core/types.ts';
import { analysisOf, applyChanges, cancelAnalysis, requestCorrection, retryAnalysis } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { foodById } from '../../db/foods.ts';
import { entryView } from '../../db/journal.ts';
import { needsKey } from '../ai.ts';
import { Changes } from '../correction/Changes.tsx';
import styles from '../correction/Correction.module.css';
import { Phrase } from '../correction/Phrase.tsx';
import { useDraft } from '../drafts.ts';
import { useOnline } from '../entry/online.ts';
import { waitingText } from '../home/waiting.ts';
import { Button, Sheet } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { closeSheet, goTab } from '../nav.ts';
import { toast } from '../toast.ts';

async function readCorrection(db: Db, entryId: number) {
  const [view, analysis] = await Promise.all([entryView(db, entryId), analysisOf(db, entryId)]);
  if (!view) return view;
  const units = new Map<number, FoodUnit[]>();
  for (const { food_id } of view.lines) if (food_id !== null) units.set(food_id, (await foodById(db, food_id))?.units ?? []);
  return { ...view, units, analysis: analysis?.kind === 'correction' ? analysis : null };
}

/**
 * Corriger une entrée d'une phrase (I14) : la phrase, l'attente, puis les différences à cocher. L'étape affichée est
 * celle de l'analyse en base : fermée pendant l'appel, la feuille se rouvre là où il en est.
 */
export function CorrectionSheet({ entryId }: { entryId: number }) {
  const found = useLive((db) => readCorrection(db, entryId), [entryId]);
  const [text, setText] = useDraft(`draft.correction.${entryId}`, '');
  // Une phrase déjà refusée, en cours de réécriture quand l'appli s'est fermée, se retrouve aussi (D4).
  const [rewriting, setRewriting] = useState(text !== '');
  const [busy, setBusy] = useState(false);
  const online = useOnline();

  /** Une écriture à la fois : un double toucher n'envoie qu'une phrase. */
  const act = async (job: (tx: Db) => Promise<void>) => {
    setBusy(true);
    try {
      await write(job);
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    if (!needsKey('correction')) return;
    await act((tx) => requestCorrection(tx, entryId, text.trim()));
    runAnalyses();
    setText('');
    setRewriting(false);
  };
  const retry = async () => {
    if (!needsKey('correction')) return;
    await act((tx) => retryAnalysis(tx, entryId));
    runAnalyses();
  };
  const giveUp = async () => {
    await act((tx) => cancelAnalysis(tx, entryId));
    closeSheet();
  };
  const apply = async (changes: readonly Change[]) => {
    let gone = false;
    await act(async (tx) => {
      await applyChanges(tx, entryId, changes);
      gone = !(await entryView(tx, entryId));
    });
    if (gone) goTab('home'); // toutes ses lignes retirées, l'entrée est partie (J1)
    else closeSheet();
    toast(gone ? 'Entrée supprimée' : 'Correction appliquée');
  };

  if (!found) return <Sheet title="Corriger">{null}</Sheet>;
  const { analysis, lines, entry, units } = found;
  const state = rewriting && analysis?.state === 'failed' ? undefined : analysis?.state;

  if (state === 'answered' && analysis?.answer)
    return (
      <Changes
        key={analysis.id}
        changes={diffLines(lines, analysis.answer.lignes)}
        units={units}
        phrase={analysis.text}
        message={analysis.answer.message}
        portions={entry.portions}
        busy={busy}
        onApply={(changes) => void apply(changes)}
        onGiveUp={() => void giveUp()}
      />
    );
  if (analysis && (state === 'waiting' || state === 'running' || state === 'answered'))
    return (
      <Sheet title="Corriger">
        <div className={styles.stack}>
          <p className={styles.phrase}>« {analysis.text} »</p>
          <p role="status" className={styles.state}>
            {waitingText(analysis, online)}
          </p>
          <p className={styles.note}>Tu peux fermer : la correction t'attendra dans l'entrée.</p>
          <Button wide onPress={closeSheet}>
            Fermer
          </Button>
          <Button tone="quiet" wide disabled={busy} onPress={() => void giveUp()}>
            Annuler la correction
          </Button>
        </div>
      </Sheet>
    );
  if (analysis && state === 'failed')
    return (
      <Sheet title="Corriger">
        <div className={styles.stack}>
          <p className={styles.phrase}>« {analysis.text} »</p>
          <p role="status">{analysis.error || "L'analyse n'a pas abouti."}</p>
          <Button tone="primary" wide disabled={busy} onPress={() => void retry()}>
            Reprendre
          </Button>
          <Button
            wide
            onPress={() => {
              setText(analysis.text);
              setRewriting(true);
            }}
          >
            Changer la phrase
          </Button>
        </div>
      </Sheet>
    );
  return <Phrase text={text} onChange={setText} busy={busy} onSend={() => void send()} />;
}
