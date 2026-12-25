import { useEffect, useRef } from 'react';
import { fmtGrams } from '../../core/format.ts';
import { changeUnit, counterOf, unitChoices } from '../../core/measure.ts';
import type { Basis, FoodUnit, Quantity, Values } from '../../core/types.ts';
import { Choice, MacroIcons, Stepper } from '../kit/index.ts';
import styles from './Entry.module.css';

/** Écrit la quantité suivante d'après celle de la base : l'écran n'a peut-être pas encore relu la dernière frappe. */
export type ChangeQuantity = (next: (now: Quantity) => Quantity) => Promise<void>;

interface LineEditorProps {
  line: Quantity & { basis: Basis; amounts: Values };
  /** Les mesures de la fiche. */
  units: readonly FoodUnit[];
  onQuantity: ChangeQuantity;
}

/** L'éditeur de quantité, sous sa ligne (J12). */
export function LineEditor({ line, units, onQuantity }: LineEditorProps) {
  const editor = useRef<HTMLDivElement>(null);
  const unit = { label: line.unit_label, amount: line.unit_amount };
  const { protein, carbs, fat } = line.amounts;
  const choices = unitChoices(line.basis, units, unit);

  useEffect(() => reveal(editor.current!.closest('li')!), []);

  const setNumber = (quantity: number) => {
    const next: Quantity = { quantity, unit_label: unit.label, unit_amount: unit.amount };
    return onQuantity(() => next);
  };
  const setUnit = (label: string) => {
    const to = choices.find((choice) => choice.label === label)!;
    // Sur iPhone, le champ garde le focus : son texte passerait dans la nouvelle mesure. Il se range d'abord dans la sienne.
    const { activeElement } = document;
    if (activeElement instanceof HTMLInputElement && activeElement.type !== 'radio') activeElement.blur();
    void onQuantity((now) => changeUnit(now, to));
  };

  return (
    <div ref={editor} className={styles.editor}>
      <MacroIcons texts={{ protein: fmtGrams(protein), carbs: fmtGrams(carbs), fat: fmtGrams(fat) }} />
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
