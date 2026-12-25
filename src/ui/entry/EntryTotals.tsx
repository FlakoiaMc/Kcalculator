import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { kcalLimits, portionsFor } from '../../core/entryKcal.ts';
import { fmtKcal } from '../../core/format.ts';
import type { AnalysisView } from '../../db/analysis.ts';
import { entryView, setEntry, type EntryView } from '../../db/journal.ts';
import { sumText } from '../home/amounts.ts';
import { NumberInput, useEcho, type Macro } from '../kit/index.ts';
import { write } from '../live.ts';
import { BigKcal, KcalCard, MacroCards, MinorCard } from './Amounts.tsx';
import styles from './Entry.module.css';

interface EntryTotalsProps {
  view: EntryView & { analysis: AnalysisView | null };
  /** La macro dont les lignes montrent leur part (J21). */
  macro: Macro | undefined;
  onMacro: (macro: Macro | undefined) => void;
}

/** Ce qu'apporte l'entrée, portions comprises. */
export function EntryTotals({ view: { entry, lines, total, analysis }, macro, onMacro }: EntryTotalsProps) {
  const limits = kcalLimits(lines);
  const notes = [
    total.kcal_unknown > 0 && 'Il manque des valeurs.',
    entry.needs_review === 1 && analysis?.checked && 'Vérifié par Claude',
  ].filter((note) => note !== false && note !== undefined);
  return (
    <div className={styles.total} role="group" aria-label="Total de l'entrée">
      <KcalCard note={notes.join(' ')}>
        {entry.needs_review === 1 && (
          <span role="img" aria-label="environ">
            ≈
          </span>
        )}
        {limits ? (
          <Kcal entryId={entry.id} kcal={total.kcal} {...limits} />
        ) : (
          <p>
            <BigKcal text={sumText(fmtKcal, total.kcal, total.kcal_unknown, total.lines)} />
          </p>
        )}
      </KcalCard>
      <MacroCards total={total} lines={total.lines} macro={macro} onMacro={onMacro} />
      <MinorCard total={total} lines={total.lines} />
    </div>
  );
}

/** Le nombre, qui s'édite quand on le touche (J20). */
function Kcal({ entryId, kcal, min, max }: { entryId: number; kcal: number; min: number; max: number }) {
  const place = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [shown, change] = useEcho<number | null>(kcal, (wanted) =>
    // Part de la base et non de l'écran, qui n'a peut-être pas encore relu la dernière frappe.
    write(async (db) => {
      const now = await entryView(db, entryId);
      const portions = now && wanted !== null ? portionsFor(now.lines, wanted) : null;
      if (portions !== null) await setEntry(db, entryId, { portions });
    }),
  );
  const edit = () => {
    flushSync(() => setEditing(true));
    place.current!.querySelector('input')!.focus(); // dans le geste, sinon iOS n'ouvre pas le clavier
  };
  return (
    <div ref={place} onBlur={() => setEditing(false)}>
      {editing ? (
        <span className={styles.editing}>
          <NumberInput label="Calories" className={styles.number} value={shown} onChange={change} decimals={0} integer min={min} max={max} />
          <small aria-hidden="true">kcal</small>
        </span>
      ) : (
        <button type="button" className={styles.touch} aria-label={`Calories, ${fmtKcal(shown)}, modifier`} onClick={edit}>
          <BigKcal text={fmtKcal(shown)} />
        </button>
      )}
    </div>
  );
}
