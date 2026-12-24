import { fmt, headline, plural } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import type { DayView } from '../../db/journal.ts';
import { readState, writeState } from '../../db/state.ts';
import type { DayBudget } from '../../db/targets.ts';
import { BigNumber, Button, MacroBar, MacroRow, MACROS, Ring } from '../kit/index.ts';
import { write } from '../live.ts';
import { push } from '../nav.ts';
import { macroText, type Mode } from './amounts.ts';
import styles from './Summary.module.css';

/** Relu dans la transaction : deux touchers rapides font bien deux bascules (J11). */
const switchMode = () =>
  write(async (tx) => {
    const display = await readState<{ mode: Mode }>(tx, 'display');
    await writeState(tx, 'display', { ...display, mode: display?.mode === 'eaten' ? 'remaining' : 'eaten' });
  });

const openTargets = () => push({ name: 'targets' });

interface SummaryProps extends Pick<DayView, 'total' | 'entries'> {
  budget: DayBudget | null;
  mode: Mode;
}

/** L'anneau, l'addition et les trois macros. */
export function Summary({ total, entries, budget, mode }: SummaryProps) {
  const eaten = round(total?.kcal ?? 0);
  const unknown = total?.kcal_unknown ?? 0;
  const toFill = entries.flatMap((entry) => entry.lines).find((line) => line.kcal === null);
  return (
    <>
      <div className={styles.summary}>
        <Ring
          ratio={budget && eaten / budget.kcal}
          foot={
            budget && (
              <Button tone="quiet" onPress={openTargets}>
                {fmt(budget.kcal)} − {fmt(eaten)}
              </Button>
            )
          }
        >
          <BigNumber
            {...headline({ budget: budget && budget.kcal, eaten, unknown, mode })}
            // Sans cible, il n'y a rien à basculer.
            onPress={budget ? () => void switchMode() : openTargets}
          />
        </Ring>
        {!budget && <Button onPress={openTargets}>Choisir mes cibles</Button>}
        {toFill && (
          <Button tone="quiet" onPress={() => push({ name: 'entry', entryId: toFill.entry_id, lineId: toFill.id })}>
            {unknown} {plural(unknown, 'ligne')} à compléter
          </Button>
        )}
      </div>
      <MacroRow>
        {MACROS.map(({ key }) => {
          const amount = total?.[key] ?? 0;
          const target = budget && budget[key];
          return (
            <MacroBar key={key} macro={key} ratio={target === null ? null : amount / (target || 1)}>
              {macroText({ eaten: amount, target, unknown: total?.[`${key}_unknown`] ?? 0, mode })}
            </MacroBar>
          );
        })}
      </MacroRow>
    </>
  );
}
