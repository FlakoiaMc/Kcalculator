import { fmt, fmtKcal, plural } from '../../core/format.ts';
import { MEAL_LABELS } from '../../core/meal.ts';
import { round } from '../../core/numbers.ts';
import { MEALS } from '../../core/types.ts';
import type { AnalysisView } from '../../db/analysis.ts';
import type { EntryView } from '../../db/journal.ts';
import { useOnline } from '../entry/online.ts';
import { copyMenu, entryMenu } from '../copy/menu.ts';
import { deleteEntry, noteAgain } from '../journal.ts';
import { Badge, IconButton, List, MacroDot, MACROS, Row, Section } from '../kit/index.ts';
import { openSheet, push } from '../nav.ts';
import { sumText } from './amounts.ts';
import styles from './Journal.module.css';
import { waitingText } from './waiting.ts';

const spokenKcal = (x: number | null) =>
  x === null ? 'calories inconnues' : `${fmt(x)} ${plural(round(x), 'kilocalorie')}`;

interface JournalProps {
  entries: readonly EntryView[];
  /** L'analyse de chaque entrée sans ligne. */
  waiting: ReadonlyMap<number, AnalysisView | null>;
}

/** Les entrées arrivent déjà dans l'ordre de J9 ; un repas sans entrée n'a pas d'intertitre. */
export function Journal({ entries, waiting }: JournalProps) {
  return MEALS.map((meal) => {
    const own = entries.filter(({ entry }) => entry.meal === meal);
    const sum = (key: 'kcal' | 'kcal_unknown' | 'lines') => own.reduce((all, { total }) => all + total[key], 0);
    // Une entrée en attente compte pour une ligne inconnue : le total dit « au moins » (J19).
    const pending = own.filter(({ lines }) => !lines.length).length;
    const total = sumText(fmtKcal, sum('kcal'), sum('kcal_unknown') + pending, sum('lines') + pending);
    const title = MEAL_LABELS[meal];
    const actions = copyMenu(own, title);
    return (
      own.length > 0 && (
        <Section
          key={meal}
          title={title}
          aside={
            <span className={styles.aside}>
              {total}
              {actions.length > 0 && (
                <IconButton label={`Plus : ${title}`} icon="more" onPress={() => openSheet({ name: 'menu', title, actions })} />
              )}
            </span>
          }
        >
          <List>
            {own.map((view) =>
              view.lines.length ? (
                <EntryRow key={view.entry.id} {...view} />
              ) : (
                <WaitingRow key={view.entry.id} {...view} analysis={waiting.get(view.entry.id) ?? null} />
              ),
            )}
          </List>
        </Section>
      )
    );
  });
}

/** Analyse pas encore faite (I12) : ni calories, ni « Noter à nouveau ». */
function WaitingRow({ entry: { id, time }, title, analysis }: EntryView & { analysis: AnalysisView | null }) {
  const state = waitingText(analysis, useOnline());
  return (
    <Row
      title={title}
      detail={
        <>
          {time} <span>{state}</span>
        </>
      }
      spoken={[title, time, state].join(', ')}
      onPress={() => push({ name: 'entry', entryId: id })}
      menu={[{ label: 'Supprimer', icon: 'trash', run: () => void deleteEntry(id) }]}
    />
  );
}

function EntryRow(view: EntryView) {
  const { entry: { id, time, needs_review }, title, total } = view;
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
        ...entryMenu(view),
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
