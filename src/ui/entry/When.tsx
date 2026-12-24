import { MEAL_LABELS } from '../../core/meal.ts';
import { MEALS, type Entry } from '../../core/types.ts';
import type { EntryPatch } from '../../db/journal.ts';
import { DayField, SelectField, TimeField } from '../kit/index.ts';
import styles from './Entry.module.css';

const MEAL_OPTIONS = MEALS.map((value) => ({ value, label: MEAL_LABELS[value] }));

/** Jour, heure et repas (J7) : trois pastilles qui se touchent. Leur nom n'est dit que par VoiceOver. */
export function When({ entry, onSave }: { entry: Entry; onSave: (patch: EntryPatch) => Promise<unknown> }) {
  return (
    <ul className={styles.when}>
      <DayField label="Jour" value={entry.day} onChange={(day) => onSave({ day })} />
      <TimeField label="Heure" value={entry.time} onChange={(time) => onSave({ time })} />
      <SelectField label="Repas" value={entry.meal} onChange={(meal) => onSave({ meal })} options={MEAL_OPTIONS} />
    </ul>
  );
}
