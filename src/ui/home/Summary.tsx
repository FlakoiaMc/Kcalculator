import { headline, plural } from '../../core/format.ts';
import { round } from '../../core/numbers.ts';
import type { Budget } from '../../core/budget.ts';
import type { DayView } from '../../db/journal.ts';
import { readState, writeState } from '../../db/state.ts';
import { BigNumber, Button, cx, MacroBar, MacroRow, MACROS, Ring, type Macro } from '../kit/index.ts';
import { write } from '../live.ts';
import { push } from '../nav.ts';
import { additionText, macroText, minorText, type Mode } from './amounts.ts';
import extras from './Extras.module.css';
import styles from './Summary.module.css';

/** Relu dans la transaction : deux touchers rapides font bien deux bascules (J11). */
const switchMode = () =>
  write(async (tx) => {
    const display = await readState<{ mode: Mode }>(tx, 'display');
    await writeState(tx, 'display', { ...display, mode: display?.mode === 'eaten' ? 'remaining' : 'eaten' });
  });

const openTargets = () => push({ name: 'targets' });

interface SummaryProps extends Pick<DayView, 'total' | 'entries'> {
  budget: Budget | null;
  mode: Mode;
}

/** L'anneau, l'addition et les trois macros. */
export function Summary({ total, entries, budget, mode }: SummaryProps) {
  const eaten = round(total?.kcal ?? 0);
  const pending = entries.filter((entry) => !entry.lines.length);
  const toComplete = total?.kcal_unknown ?? 0;
  /** Un repas en attente aussi manque au total (J19). */
  const unknown = (key: 'kcal' | Macro) => (total?.[`${key}_unknown`] ?? 0) + pending.length;
  const lines = entries.reduce((sum, entry) => sum + entry.lines.length, 0);
  /** Sport et report : ce que l'addition a de plus. */
  const pieces = Number(!!budget?.sport) + Number(!!budget?.report);
  const toFill = entries.flatMap((entry) => entry.lines).find((line) => line.kcal === null);
  return (
    <>
      <div className={cx(styles.summary, pieces > 0 && styles.long, pieces > 1 && styles.longer)}>
        <Ring
          ratio={budget && eaten / budget.kcal}
          foot={
            budget && (
              <Button tone="quiet" onPress={openTargets}>
                {additionText(budget, eaten)}
              </Button>
            )
          }
        >
          <BigNumber
            {...headline({ budget: budget && budget.kcal, eaten, unknown: unknown('kcal'), mode })}
            // Sans cible, il n'y a rien à basculer.
            onPress={budget ? () => void switchMode() : openTargets}
          />
        </Ring>
        {!budget && <Button onPress={openTargets}>Choisir mes cibles</Button>}
        {toFill && (
          <Button tone="quiet" onPress={() => push({ name: 'entry', entryId: toFill.entry_id, lineId: toFill.id })}>
            {toComplete} {plural(toComplete, 'ligne')} à compléter
          </Button>
        )}
        {pending[0] && (
          <Button tone="quiet" onPress={() => push({ name: 'entry', entryId: pending[0]!.entry.id })}>
            {pending.length} repas en attente
          </Button>
        )}
      </div>
      <div className={extras.nutrients}>
        <MacroRow>
          {MACROS.map(({ key }) => {
            const amount = total?.[key] ?? 0;
            const target = budget && budget[key];
            return (
              <MacroBar key={key} macro={key} ratio={target === null ? null : amount / (target || 1)}>
                {macroText({ eaten: amount, target, unknown: unknown(key), mode })}
              </MacroBar>
            );
          })}
        </MacroRow>
        {total && (
          <p className={extras.minor}>{minorText(total, lines, pending.length)}</p>
        )}
      </div>
    </>
  );
}
