import type { Budget } from '../../core/budget.ts';
import { fmt, headline, plural } from '../../core/format.ts';
import { BLOCK_OF, dayBlocks, type Eaten } from '../../core/gauge.ts';
import { SECTION_LABELS, sectionOf } from '../../core/meal.ts';
import { round } from '../../core/numbers.ts';
import { SECTIONS } from '../../core/types.ts';
import type { DayView, EntryView } from '../../db/journal.ts';
import { readState, writeState } from '../../db/state.ts';
import { Button, Hero, MACROS, StatCard, StatRow, Swatch, type Macro } from '../kit/index.ts';
import { write } from '../live.ts';
import { push } from '../nav.ts';
import { additionText, macroFigure, type Mode } from './amounts.ts';
import styles from './Home.module.css';

/** Relu dans la transaction : deux touchers rapides font bien deux bascules (J11). */
const switchMode = () =>
  write(async (tx) => {
    const display = await readState<{ mode: Mode }>(tx, 'display');
    await writeState(tx, 'display', { ...display, mode: display?.mode === 'eaten' ? 'remaining' : 'eaten' });
  });

const openTargets = () => push({ name: 'targets' });

export interface SummaryProps extends Pick<DayView, 'total' | 'entries'> {
  budget: Budget | null;
  mode: Mode;
}

/** Les calories connues de chaque section : ce que montrent les blocs (J32). */
export const eatenBySection = (entries: readonly EntryView[]): Eaten => {
  const eaten: Eaten = { breakfast: 0, lunch: 0, dinner: 0 };
  for (const { entry, total } of entries) eaten[sectionOf(entry.meal)] += total.kcal;
  return eaten;
};

/** Page 1 : la jauge du jour, son addition, sa légende, et une tuile par macro. */
export function Summary({ total, entries, budget, mode }: SummaryProps) {
  const eaten = round(total?.kcal ?? 0);
  const pending = entries.filter((entry) => !entry.lines.length);
  const toComplete = total?.kcal_unknown ?? 0;
  /** Un repas en attente aussi manque au total (J19). */
  const unknown = (key: 'kcal' | Macro) => (total?.[`${key}_unknown`] ?? 0) + pending.length;
  const toFill = entries.flatMap((entry) => entry.lines).find((line) => line.kcal === null);
  const sections = eatenBySection(entries);
  const left = budget && budget.kcal - eaten;
  return (
    <>
      <Hero
        {...headline({ budget: budget && budget.kcal, eaten, unknown: unknown('kcal'), mode })}
        blocks={dayBlocks(sections, budget && budget.kcal)}
        over={left !== null && left < 0 && mode === 'remaining'}
        // Sans cible, il n'y a rien à basculer.
        onPress={budget ? () => void switchMode() : openTargets}
        chip={
          <Button small onPress={openTargets}>
            {budget ? additionText(budget, eaten) : 'Choisir mes cibles'}
          </Button>
        }
      >
        <p className={styles.legend}>
          {SECTIONS.filter((section) => round(sections[section]) > 0).map((section) => (
            <span key={section}>
              <Swatch block={BLOCK_OF[section]} />
              {SECTION_LABELS[section]} <b>{fmt(sections[section])}</b>
            </span>
          ))}
          {left !== null && (
            <span>
              <Swatch block={left < 0 ? 'over' : 'empty'} />
              {left < 0 ? 'Trop' : 'Reste'} <b>{fmt(Math.abs(left))}</b>
            </span>
          )}
        </p>
        {(toFill || pending[0]) && (
          <div className={styles.chips}>
            {toFill && (
              <Button small onPress={() => push({ name: 'entry', entryId: toFill.entry_id, lineId: toFill.id })}>
                {toComplete} {plural(toComplete, 'ligne')} à compléter
              </Button>
            )}
            {pending[0] && (
              <Button small onPress={() => push({ name: 'entry', entryId: pending[0]!.entry.id })}>
                {pending.length} repas en attente
              </Button>
            )}
          </div>
        )}
      </Hero>
      <StatRow>
        {MACROS.map(({ key, label, feminine }) => {
          const amount = total?.[key] ?? 0;
          const target = budget && budget[key];
          return (
            <StatCard
              key={key}
              label={label}
              {...macroFigure({ eaten: amount, target, unknown: unknown(key), mode, feminine })}
              ratio={target === null ? null : amount / (target || 1)}
              tone={key}
              icon={key}
            />
          );
        })}
      </StatRow>
    </>
  );
}
