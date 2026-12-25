import { useEffect, useRef, type FocusEvent } from 'react';
import { fmtGrams } from '../../core/format.ts';
import { changeUnit, counterOf, unitChoices, type Counter } from '../../core/measure.ts';
import type { Basis, FoodUnit, Quantity, Values } from '../../core/types.ts';
import { Choice, MacroIcons, Stepper } from '../kit/index.ts';
import styles from './Entry.module.css';

/** Écrit la quantité suivante d'après celle de la base : l'écran n'a peut-être pas encore relu la dernière frappe. */
export type ChangeQuantity = (next: (now: Quantity) => Quantity) => Promise<void>;

interface LineEditorProps {
  line: Quantity & { basis: Basis; amounts: Values };
  /** Les mesures de la fiche. */
  units: readonly FoodUnit[];
  /** Le pas et les bornes, s'ils ne sont pas ceux de la mesure : « Pour 100 g » (J36). */
  counter?: Counter | undefined;
  onQuantity: ChangeQuantity;
  /** Le nombre tapé, puis le clavier rangé. */
  onTyped?: (() => void) | undefined;
}

/** L'éditeur de quantité, sous sa ligne (J12). */
export function LineEditor({ line, units, counter, onQuantity, onTyped }: LineEditorProps) {
  const editor = useRef<HTMLDivElement>(null);
  const unit = { label: line.unit_label, amount: line.unit_amount };
  const { protein, carbs, fat } = line.amounts;
  const choices = unitChoices(line.basis, units, unit);
  const pressing = usePressing();
  const settling = useRef(false);

  useEffect(() => reveal(editor.current!.closest('li')!), []);

  const setNumber = (quantity: number) => {
    const next: Quantity = { quantity, unit_label: unit.label, unit_amount: unit.amount };
    return onQuantity(() => next);
  };
  const setUnit = (label: string) => {
    const to = choices.find((choice) => choice.label === label)!;
    // Sur iPhone, le champ garde le focus : son texte passerait dans la nouvelle mesure. Il se range d'abord dans la sienne.
    const { activeElement } = document;
    settling.current = true;
    if (activeElement instanceof HTMLInputElement && activeElement.type !== 'radio') activeElement.blur();
    settling.current = false;
    void onQuantity((now) => changeUnit(now, to));
  };
  // « OK » du clavier, et rien d'autre : un toucher ailleurs déplacerait l'écran sous le doigt, une appli quittée n'a rien fini.
  const onBlur = ({ target, relatedTarget }: FocusEvent) => {
    const typed = target instanceof HTMLInputElement && target.type !== 'radio' && document.activeElement !== target;
    if (typed && !relatedTarget && !pressing.current && !settling.current) onTyped?.();
  };

  return (
    <div ref={editor} className={styles.editor} onBlur={onBlur}>
      <MacroIcons texts={{ protein: fmtGrams(protein), carbs: fmtGrams(carbs), fat: fmtGrams(fat) }} />
      <Stepper label="Quantité" value={line.quantity} onChange={setNumber} {...(counter ?? counterOf(unit))} />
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

/** Le doigt est sur l'écran. */
function usePressing() {
  const pressing = useRef(false);
  useEffect(() => {
    const stop = new AbortController();
    const on = (type: string, down: boolean) =>
      window.addEventListener(type, () => (pressing.current = down), { capture: true, passive: true, signal: stop.signal });
    on('pointerdown', true);
    on('pointerup', false);
    on('pointercancel', false);
    return () => stop.abort();
  }, []);
  return pressing;
}

/** Amène la ligne ouverte à l'écran. Pas scrollIntoView : il décalerait aussi l'écran encore en train de glisser. */
function reveal(row: HTMLElement): void {
  const scroller = row.closest('[data-scroll]')!;
  const [inside, around] = [row.getBoundingClientRect(), scroller.getBoundingClientRect()];
  const below = inside.bottom + 16 - around.bottom;
  if (below > 0) scroller.scrollTop += Math.min(below, inside.top - around.top);
}
