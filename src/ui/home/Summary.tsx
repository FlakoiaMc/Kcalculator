import { headline, plural } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import type { Budget } from '../../core/budget.ts';
import type { DayView } from '../../db/journal.ts';
import { readState, writeState } from '../../db/state.ts';
import { Button, Hero, MACROS, StatCard, StatRow, type Macro } from '../kit/index.ts';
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

/** Page 1 : les calories, leur addition, et une carte par macro. */
export function Summary({ total, entries, budget, mode }: SummaryProps) {
  const eaten = round(total?.kcal ?? 0);
  const pending = entries.filter((entry) => !entry.lines.length);
  const toComplete = total?.kcal_unknown ?? 0;
  /** Un repas en attente aussi manque au total (J19). */
  const unknown = (key: 'kcal' | Macro) => (total?.[`${key}_unknown`] ?? 0) + pending.length;
  const toFill = entries.flatMap((entry) => entry.lines).find((line) => line.kcal === null);
  return (
    <>
      <Hero
        {...headline({ budget: budget && budget.kcal, eaten, unknown: unknown('kcal'), mode })}
        ratio={budget && eaten / budget.kcal}
        // Sans cible, il n'y a rien à basculer.
        onPress={budget ? () => void switchMode() : openTargets}
      >
        <div className={styles.chips}>
          <Button onPress={openTargets}>{budget ? additionText(budget, eaten) : 'Choisir mes cibles'}</Button>
          {toFill && (
            <Button onPress={() => push({ name: 'entry', entryId: toFill.entry_id, lineId: toFill.id })}>
              {toComplete} {plural(toComplete, 'ligne')} à compléter
            </Button>
          )}
          {pending[0] && (
            <Button onPress={() => push({ name: 'entry', entryId: pending[0]!.entry.id })}>{pending.length} repas en attente</Button>
          )}
        </div>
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
