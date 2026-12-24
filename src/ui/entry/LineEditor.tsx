import { useEffect, useRef } from 'react';
import { changeUnit, counterOf, unitChoices } from '../../core/measure.ts';
import type { FoodUnit, Quantity } from '../../core/types.ts';
import { entryView, setQuantity, type LineView } from '../../db/journal.ts';
import { Choice, MacroDots, Stepper } from '../kit/index.ts';
import { write } from '../live.ts';
import styles from './Entry.module.css';

/** L'éditeur de quantité, sous sa ligne (J12). `units` : les mesures de la fiche. */
export function LineEditor({ line, units }: { line: LineView; units: readonly FoodUnit[] }) {
  const editor = useRef<HTMLDivElement>(null);
  const unit = { label: line.unit_label, amount: line.unit_amount };
  const choices = unitChoices(line.basis, units, unit);

  useEffect(() => reveal(editor.current!.closest('li')!), []);

  const setNumber = (quantity: number) => {
    const next: Quantity = { quantity, unit_label: unit.label, unit_amount: unit.amount };
    return write((db) => setQuantity(db, line.id, next));
  };
  const setUnit = (label: string) => {
    const to = choices.find((choice) => choice.label === label)!;
    // Sur iPhone, le champ garde le focus : son texte passerait dans la nouvelle mesure. Il se range d'abord dans la sienne.
    const { activeElement } = document;
    if (activeElement instanceof HTMLInputElement && activeElement.type !== 'radio') activeElement.blur();
    // Part de la base et non de l'écran, qui n'a peut-être pas encore relu la dernière frappe.
    void write(async (db) => {
      const now = (await entryView(db, line.entry_id))?.lines.find(({ id }) => id === line.id);
      if (now) await setQuantity(db, line.id, changeUnit(now, to));
    });
  };

  return (
    <div ref={editor} className={styles.editor}>
      <MacroDots protein={line.amounts.protein} carbs={line.amounts.carbs} fat={line.amounts.fat} />
      <Stepper label="Quantité" value={line.quantity} onChange={setNumber} {...counterOf(unit)} />
      <Choice
        label="Mesure"
        value={unit.label}
        onChange={setUnit}
        options={choices.map(({ label }) => ({ value: label, label }))}
      />
      {(line.basis === 'ml' || unit.label === 'ml') && <p className={styles.note}>1 ml compte pour 1 g</p>}
    </div>
  );
}

/** Amène la ligne ouverte à l'écran. Pas scrollIntoView : il décalerait aussi l'écran encore en train de glisser. */
function reveal(row: HTMLElement): void {
  const scroller = row.closest('[data-scroll]')!;
  const [inside, around] = [row.getBoundingClientRect(), scroller.getBoundingClientRect()];
  const below = inside.bottom + 16 - around.bottom;
  if (below > 0) scroller.scrollTop += Math.min(below, inside.top - around.top);
}
