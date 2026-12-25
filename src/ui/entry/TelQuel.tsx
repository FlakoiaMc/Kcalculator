import { fmt, fmtKcal } from '../../core/format.ts';
import { baseUnit, changeUnit, counterOf } from '../../core/measure.ts';
import { servingUnit } from '../../core/portion.ts';
import type { FoodUnit, Unit } from '../../core/types.ts';
import type { LineView } from '../../db/journal.ts';
import { Icon, Segments } from '../kit/index.ts';
import { openSheet } from '../nav.ts';
import { FoodPicture } from '../picture/FoodPicture.tsx';
import { quantityWriter } from './LineRow.tsx';
import meal from './Meal.module.css';
import { Part } from './Part.tsx';

const isWeight = (label: string) => label === 'g' || label === 'ml';

/** « Ma part » d'une ligne seule (J4) : dans sa mesure, des œufs ou des grammes. */
export function LinePart({ line, dish = false }: { line: LineView; dish?: boolean }) {
  const { quantity, unit_label: label, unit_amount: amount } = line;
  const weighed = isWeight(label);
  return (
    <Part
      value={quantity}
      {...counterOf({ label, amount })}
      unit={weighed ? label : undefined}
      what={weighed || dish || line.basis === 'piece' ? undefined : label}
      onChange={(next) => quantityWriter(line)(() => ({ quantity: next, unit_label: label, unit_amount: amount }))}
    />
  );
}

/** « 1 part = 300 g, 133 kcal pour 100 g ». */
function worthText({ basis, kcal }: LineView, serving: Unit | null): string {
  if (basis === 'piece') return `1\u00a0pièce = ${fmtKcal(kcal)}`;
  return `${serving ? `1 part = ${fmt(serving.amount)}\u00a0${basis}, ` : ''}${fmtKcal(kcal)} pour 100\u00a0${basis}`;
}

/** Un plat noté tel quel (J4, A20) : ma part, en parts ou en grammes, ce que vaut une part, et de quoi en faire un groupe. */
export function TelQuel({ line, units }: { line: LineView; units: readonly FoodUnit[] }) {
  const weighed = isWeight(line.unit_label);
  const own = weighed || line.basis === 'piece' ? null : { label: line.unit_label, amount: line.unit_amount };
  const serving = own ?? servingUnit(units);
  const onWay = (way: 'parts' | 'grams') => {
    const to = way === 'parts' ? serving! : baseUnit(line.basis);
    void quantityWriter(line)((now) => changeUnit(now, to));
  };
  return (
    <>
      {serving && line.basis !== 'piece' && (
        <Segments
          label="Compter en"
          options={[{ value: 'parts', label: 'Parts' }, { value: 'grams', label: 'Grammes' }]}
          value={weighed ? 'grams' : 'parts'}
          onChange={onWay}
        />
      )}
      <LinePart key={line.unit_label} line={line} dish />
      <p className={meal.worth}>{worthText(line, serving)}</p>
      <button type="button" className={meal.salad} onClick={() => openSheet({ name: 'add', entryId: line.entry_id })}>
        <span className={meal.plates}>
          {SALAD.map((food) => (
            <span key={food.key}>
              <FoodPicture food={food} size={29} />
            </span>
          ))}
        </span>
        <span className={meal.asked}>
          Avec une salade ?<small> Ajoute-la : la ligne devient un groupe</small>
        </span>
        <Icon name="next" size={17} />
      </button>
    </>
  );
}

const SALAD = [
  { name: 'Salade', key: 'lettuce' },
  { name: 'Tomate', key: 'tomatoes' },
  { name: 'Fromage', key: 'cheese' },
];
