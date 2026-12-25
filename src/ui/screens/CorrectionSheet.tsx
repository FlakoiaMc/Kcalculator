import { useState } from 'react';
import { runAnalyses } from '../../ai/queue.ts';
import { diffLines, type Change } from '../../core/diff.ts';
import type { FoodUnit } from '../../core/types.ts';
import { analysisOf, applyChanges, cancelAnalysis, requestCorrection, retryAnalysis } from '../../db/analysis.ts';
import type { Db } from '../../db/db.ts';
import { foodById } from '../../db/foods.ts';
import { bornFromPack, entryView, setEntry, type LineView } from '../../db/journal.ts';
import { needsKey } from '../ai.ts';
import { Changes } from '../correction/Changes.tsx';
import styles from '../correction/Correction.module.css';
import { Phrase } from '../correction/Phrase.tsx';
import { useDraft } from '../drafts.ts';
import { isDetail, suggestion } from '../entry/detail.ts';
import { useOnline } from '../entry/online.ts';
import { isDish } from '../entry/read.ts';
import { waitingText } from '../home/waiting.ts';
import { Button, Sheet } from '../kit/index.ts';
import { useLive, write } from '../live.ts';
import { closeSheet, goTab } from '../nav.ts';
import { toast } from '../toast.ts';

async function readCorrection(db: Db, entryId: number) {
  const [view, analysis] = await Promise.all([entryView(db, entryId), analysisOf(db, entryId)]);
  if (!view) return view;
  const units = new Map<number, FoodUnit[]>();
  /** Les plats notés tels quels (A20), par leur fiche : vrai, un emballage. */
  const dishes = new Map<number, boolean>();
  for (const { food_id } of view.lines) {
    const card = food_id === null ? null : await foodById(db, food_id);
    if (!card) continue;
    units.set(card.food.id, card.units);
    if (isDish(card.food)) dishes.set(card.food.id, card.food.is_dish === 1);
  }
  return { ...view, units, dishes, analysis: analysis?.kind === 'correction' ? analysis : null };
}

/**
 * Corriger une entrée d'une phrase (I14) : la phrase, l'attente, puis les différences à cocher. L'étape affichée est
 * celle de l'analyse en base : fermée pendant l'appel, la feuille se rouvre là où il en est.
 */
export function CorrectionSheet({ entryId }: { entryId: number }) {
  const found = useLive((db) => readCorrection(db, entryId), [entryId]);
  // « Détailler avec Claude » (A20) a déjà écrit sa phrase.
  const [first] = useState(suggestion);
  const [text, setText] = useDraft(`draft.correction.${entryId}`, first);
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
  const apply = async (changes: readonly Change[], dish: LineView | undefined) => {
    let gone = false;
    await act(async (tx) => {
      const run = () => applyChanges(tx, entryId, changes);
      const replaced = dish && changes.some(({ kind, checked, line }) => checked && kind !== 'kept' && line?.id === dish.id);
      const packed = replaced && found!.dishes.get(dish.food_id!);
      await (packed ? bornFromPack(tx, entryId, dish.food_id!, run) : run());
      const view = await entryView(tx, entryId);
      gone = !view;
      // Ses aliments, eux, ne diraient plus ce que c'était (A17).
      if (view && replaced && !view.entry.name) await setEntry(tx, entryId, { name: found!.title });
    });
    if (gone) goTab('home'); // toutes ses lignes retirées, l'entrée est partie (J1)
    else closeSheet();
    toast(gone ? 'Entrée supprimée' : 'Correction appliquée');
  };

  if (!found) return <Sheet title="Corriger">{null}</Sheet>;
  const { analysis, lines, units, dishes } = found;
  const state = rewriting && analysis?.state === 'failed' ? undefined : analysis?.state;

  if (state === 'answered' && analysis?.answer) {
    // Le plat à détailler s'en va, même saisi à la main : c'est ce qui vient d'être demandé, et le garder compterait deux fois (A20).
    const plain = isDetail(analysis.text) ? lines.filter(({ food_id }) => food_id !== null && dishes.has(food_id)) : [];
    const dish = plain.length > 1 ? plain.find(({ name }) => analysis.text.includes(name)) : plain[0];
    return (
      <Changes
        key={analysis.id}
        changes={diffLines(lines, analysis.answer.lignes).map((change) => (dish && change.line?.id === dish.id ? { ...change, checked: true } : change))}
        units={units}
        phrase={analysis.text}
        message={analysis.answer.message}
        busy={busy}
        onApply={(changes) => void apply(changes, dish)}
        onGiveUp={() => void giveUp()}
      />
    );
  }
  if (analysis && (state === 'waiting' || state === 'running' || state === 'answered'))
    return (
      <Sheet title="Corriger">
        <div className={styles.stack}>
          <p className={styles.phrase}>« {analysis.text} »</p>
          <p role="status" className={styles.state}>
            {waitingText(analysis, online)}
          </p>
          <p className={styles.note}>Tu peux fermer : la correction t'attendra dans l'entrée.</p>
          <Button tone="card" wide onPress={closeSheet}>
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
          <p role="status" className={styles.state}>
            {analysis.error || "L'analyse n'a pas abouti."}
          </p>
          <Button tone="primary" wide disabled={busy} onPress={() => void retry()}>
            Reprendre
          </Button>
          <Button
            tone="card"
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
