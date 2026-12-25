import { useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { kcalLimits, portionsFor } from '../../core/entryKcal.ts';
import { fmt, fmtKcal } from '../../core/format.ts';
import { entryView, setEntry } from '../../db/journal.ts';
import { sumText } from '../home/amounts.ts';
import { NumberInput, useEcho, type Macro } from '../kit/index.ts';
import { write } from '../live.ts';
import { MacroTiles } from './MacroTiles.tsx';
import styles from './Meal.module.css';
import type { MealView } from './read.ts';

interface EntryTotalsProps {
  view: MealView;
  /** La macro dont les lignes montrent leur part (J21). */
  macro: Macro | undefined;
  onMacro: (macro: Macro | undefined) => void;
}

/** Ce qu'apporte ma part : les calories en très grand, face au nom ; ce que dit l'étiquette ; les trois macros. */
export function EntryTotals({ view: { entry, lines, total, analysis, packagings }, macro, onMacro }: EntryTotalsProps) {
  const limits = kcalLimits(lines, entry.portions);
  const labels = packagings.filter(({ split, kcal }) => split && kcal !== null);
  const notes = [
    ...labels.map(({ name, kcal, grams, unit }) => `${packagings.length > 1 ? `${name}, étiquette` : 'Étiquette'} : ${fmtKcal(kcal)} pour ${fmt(grams)}\u00a0${unit}`),
    total.kcal_unknown > 0 && 'Il manque des valeurs.',
    entry.needs_review === 1 && analysis?.checked && 'Vérifié par Claude',
  ].filter((note): note is string => !!note);
  return (
    <div className={styles.total} role="group" aria-label="Total du repas">
      <div className={styles.kcal}>
        {entry.needs_review === 1 && (
          <span className={styles.about} role="img" aria-label="environ">
            ≈
          </span>
        )}
        {limits ? (
          <Kcal entryId={entry.id} kcal={total.kcal} {...limits} />
        ) : (
          <p>
            <KcalText text={sumText(fmtKcal, total.kcal, total.kcal_unknown, total.lines)} />
          </p>
        )}
      </div>
      {notes.length > 0 && (
        <div className={styles.notes}>
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}
      <MacroTiles total={total} macro={macro} onMacro={onMacro} />
    </div>
  );
}

/** « au moins 1 140 kcal » : le nombre en très grand, les mots en petit, au-dessus et dessous. */
function KcalText({ text }: { text: string }) {
  const [, before, number] = /^(au moins )?(.*)\u00a0kcal$/.exec(text)!;
  return (
    <>
      {before && <small>{before}</small>}
      <b>{number}</b>
      <small>{'\u00a0'}kcal</small>
    </>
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
      const portions = now && wanted !== null ? portionsFor(now.lines, wanted, now.entry.portions) : null;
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
        <span className={styles.editing} style={{ '--chars': fmt(shown ?? 0).length } as CSSProperties}>
          <NumberInput label="Calories" value={shown} onChange={change} decimals={0} integer min={min} max={max} />
          <small aria-hidden="true">kcal</small>
        </span>
      ) : (
        <button type="button" className={styles.touch} aria-label={`Calories, ${fmtKcal(shown)}, modifier`} onClick={edit}>
          <KcalText text={fmtKcal(shown)} />
        </button>
      )}
    </div>
  );
}
