import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { kcalLimits, portionsFor } from '../../core/entryKcal.ts';
import { fmtGrams, fmtKcal } from '../../core/format.ts';
import { approve } from '../../db/analysis.ts';
import { entryView, setEntry, type EntryView } from '../../db/journal.ts';
import { minorText, sumText } from '../home/amounts.ts';
import { Button, Card, MacroBar, MacroRow, MACROS, NumberInput, useEcho, type Macro } from '../kit/index.ts';
import { write } from '../live.ts';
import styles from './Entry.module.css';

interface EntryTotalsProps {
  view: EntryView;
  /** La macro dont les lignes montrent leur part (J21). */
  macro: Macro | undefined;
  onMacro: (macro: Macro | undefined) => void;
}

/** Ce qu'apporte l'entrée, portions comprises. */
export function EntryTotals({ view: { entry, lines, total }, macro, onMacro }: EntryTotalsProps) {
  const limits = kcalLimits(lines);
  return (
    <Card>
      <div className={styles.total} role="group" aria-label="Total de l'entrée">
        <div className={styles.head}>
          <div className={styles.kcal}>
            {entry.needs_review === 1 && (
              <span className={styles.about} role="img" aria-label="environ">
                ≈
              </span>
            )}
            {limits ? (
              <Kcal entryId={entry.id} kcal={total.kcal} {...limits} />
            ) : (
              <p>{sumText(fmtKcal, total.kcal, total.kcal_unknown, total.lines)}</p>
            )}
          </div>
          {entry.needs_review === 1 && (
            <Button tone="primary" icon="check" onPress={() => void write((db) => approve(db, entry.id))}>
              C'est bon
            </Button>
          )}
        </div>
        {total.kcal_unknown > 0 && <p className={styles.note}>Il manque des valeurs.</p>}
        <MacroRow>
          {MACROS.map(({ key }) => (
            <button
              key={key}
              type="button"
              className={styles.macro}
              aria-pressed={macro === key}
              onClick={() => onMacro(macro === key ? undefined : key)}
            >
              <MacroBar macro={key} ratio={null}>
                {sumText(fmtGrams, total[key], total[`${key}_unknown`], total.lines)}
              </MacroBar>
            </button>
          ))}
        </MacroRow>
        <p className={styles.note}>{minorText(total, total.lines)}</p>
      </div>
    </Card>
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
          <span aria-hidden="true">kcal</span>
        </span>
      ) : (
        <button type="button" className={styles.touch} aria-label={`Calories, ${fmtKcal(shown)}, modifier`} onClick={edit}>
          {fmtKcal(shown)}
        </button>
      )}
    </div>
  );
}
