import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { fmt } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import { setWater } from '../../db/water.ts';
import { FieldRow, List, NumberInput, useEcho } from '../kit/index.ts';
import { write } from '../live.ts';
import styles from './Extras.module.css';

/** L'eau du jour, en litres, seulement s'il y en a ; la toucher l'édite (S9). Zéro l'efface. */
export function Water({ day, ml }: { day: string; ml: number }) {
  const place = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [shown, change] = useEcho<number | null>(ml / 1000, (litres) =>
    write((db) => setWater(db, day, round((litres ?? 0) * 1000))),
  );
  // Pendant la frappe de « 0,5 », le zéro ne doit pas emporter le champ.
  if (!shown && !editing) return null;
  const edit = () => {
    flushSync(() => setEditing(true));
    place.current!.querySelector('input')!.focus(); // dans le geste, sinon iOS n'ouvre pas le clavier
  };
  return (
    <div ref={place} onBlur={() => setEditing(false)}>
      <List>
        {editing ? (
          <FieldRow label="Eau" unit="l">
            {(id) => (
              <NumberInput id={id} className={styles.input} value={shown} onChange={change} decimals={2} min={0} max={20} />
            )}
          </FieldRow>
        ) : (
          <FieldRow label="Eau">
            {(id) => (
              <button id={id} type="button" className={styles.touch} aria-label={`Eau, ${fmt(shown!, 2)} l, modifier`} onClick={edit}>
                {fmt(shown!, 2)}{'\u00a0'}l
              </button>
            )}
          </FieldRow>
        )}
      </List>
    </div>
  );
}
