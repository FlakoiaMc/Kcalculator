import { BLOCK_OF } from '../../core/gauge.ts';
import { SECTION_OPTIONS, sectionOf } from '../../core/meal.ts';
import type { Entry } from '../../core/types.ts';
import type { EntryPatch } from '../../db/journal.ts';
import { cx, DayField, Icon, SelectField, TimeField, type IconName } from '../kit/index.ts';
import { useNav } from '../nav.ts';
import styles from './Meal.module.css';

interface WhenProps {
  entry: Entry;
  /** La marque d'un produit seul (A20). */
  brand: string | null;
  onSave: (patch: EntryPatch) => Promise<unknown>;
}

/** Section, heure, et jour si ce n'est pas aujourd'hui (J7) : des pastilles qui se touchent. Leur nom n'est dit que par VoiceOver. */
export function When({ entry, brand, onSave }: WhenProps) {
  const today = useNav((state) => state.today);
  const section = sectionOf(entry.meal);
  return (
    <div className={cx(styles.when, styles[section])}>
      <span className={styles.sign} data-decor>
        <Icon name={BLOCK_OF[section] as IconName} size="1.06rem" />
      </span>
      <ul>
        <SelectField label="Section" value={section} onChange={(meal) => onSave({ meal })} options={SECTION_OPTIONS} />
        <TimeField label="Heure" value={entry.time} onChange={(time) => onSave({ time })} />
        {entry.day !== today && <DayField label="Jour" value={entry.day} onChange={(day) => onSave({ day })} />}
        {brand && (
          <li>
            <span className={styles.brand}>{brand}</span>
          </li>
        )}
      </ul>
    </div>
  );
}
