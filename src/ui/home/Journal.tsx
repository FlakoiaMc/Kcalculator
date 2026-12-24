import { fmt, fmtKcal, plural } from '../../core/format.ts';
import { MEAL_LABELS } from '../../core/meal.ts';
import { round } from '../../core/numbers.ts';
import { MEALS } from '../../core/types.ts';
import type { EntryView } from '../../db/journal.ts';
import { deleteEntry, noteAgain } from '../journal.ts';
import { Badge, List, MacroDot, MACROS, Row, Section } from '../kit/index.ts';
import { push } from '../nav.ts';
import { sumText } from './amounts.ts';
import styles from './Journal.module.css';

const spokenKcal = (x: number | null) =>
  x === null ? 'calories inconnues' : `${fmt(x)} ${plural(round(x), 'kilocalorie')}`;

/** Les entrées arrivent déjà dans l'ordre de J9 ; un repas sans entrée n'a pas d'intertitre. */
export function Journal({ entries }: { entries: readonly EntryView[] }) {
  return MEALS.map((meal) => {
    const own = entries.filter(({ entry }) => entry.meal === meal);
    const sum = (key: 'kcal' | 'kcal_unknown' | 'lines') => own.reduce((all, { total }) => all + total[key], 0);
    return (
      own.length > 0 && (
        <Section key={meal} title={MEAL_LABELS[meal]} aside={sumText(fmtKcal, sum('kcal'), sum('kcal_unknown'), sum('lines'))}>
          <List>
            {own.map((view) => (
              <EntryRow key={view.entry.id} {...view} />
            ))}
          </List>
        </Section>
      )
    );
  });
}

function EntryRow({ entry: { id, time, needs_review }, title, total }: EntryView) {
  const kcal = (unit: typeof fmtKcal) => sumText(unit, total.kcal, total.kcal_unknown, total.lines);
  return (
    <Row
      title={title}
      tags={needs_review === 1 && <Badge>≈</Badge>}
      value={kcal(fmtKcal)}
      detail={
        <>
          {time} <EntryMacros total={total} />
        </>
      }
      spoken={[title, time, kcal(spokenKcal), needs_review && 'quantités à vérifier'].filter(Boolean).join(', ')}
      onPress={() => push({ name: 'entry', entryId: id })}
      menu={[
        { label: 'Noter à nouveau', icon: 'again', run: () => void noteAgain(id) },
        { label: 'Supprimer', icon: 'trash', run: () => void deleteEntry(id) },
      ]}
    />
  );
}

/** MacroDots du kit, avec en plus « au moins » (J19). */
function EntryMacros({ total }: Pick<EntryView, 'total'>) {
  const grams = (x: number | null) => (x === null ? '?' : fmt(x));
  return (
    <span className={styles.macros}>
      {MACROS.map(({ key, letter }) => (
        <span key={key}>
          <MacroDot macro={key} />
          {letter} {sumText(grams, total[key], total[`${key}_unknown`], total.lines)}
        </span>
      ))}
    </span>
  );
}
