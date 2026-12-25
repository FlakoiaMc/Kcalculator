import { enough, isVegetarian, markers, type Period } from '../../core/diet.ts';
import { hints } from '../../core/hints.ts';
import type { Span } from '../../core/progress.ts';
import { dietOf } from '../../db/diet.ts';
import { readState } from '../../db/state.ts';
import { budgetOn } from '../../db/targets.ts';
import styles from '../analysis/Analysis.module.css';
import { HintsCard } from '../analysis/HintsCard.tsx';
import { MarkerList } from '../analysis/MarkerList.tsx';
import { EmptyState, Screen } from '../kit/index.ts';
import { FODMAP_STRICT } from '../library.ts';
import { useLive } from '../live.ts';
import { useNav } from '../nav.ts';
import { TabDock } from '../TabBar.tsx';

const TITLES: Record<Span, string> = { 7: 'Repères de la semaine', 30: 'Repères des 30\u00a0jours', 90: 'Repères des 90\u00a0jours' };

/** Les neuf repères d'une période, et deux pistes au plus (S22, S23). */
export function MarkersScreen({ span }: { span: Span }) {
  const today = useNav((state) => state.today);
  const read = useLive(async (db) => {
    const [{ now }, budget, strict] = await Promise.all([dietOf(db, span, today), budgetOn(db, today), readState<boolean>(db, FODMAP_STRICT)]);
    return { period: now, budget: budget?.kcal ?? null, strict: strict ?? false };
  }, [span, today]);
  return (
    <Screen title={TITLES[span]} floating={<TabDock />}>
      {read && <Content {...read} />}
    </Screen>
  );
}

function Content({ period, budget, strict }: { period: Period; budget: number | null; strict: boolean }) {
  const state = enough(period); // un repas retiré, ou minuit passé, peut ne plus suffire
  if (!state.ok) return <EmptyState text={state.text} />;
  const nine = markers(period);
  return (
    <div className={styles.group}>
      <HintsCard hints={hints(nine, { budget, strict, vegetarian: isVegetarian(period) })} />
      <MarkerList markers={nine} />
    </div>
  );
}
