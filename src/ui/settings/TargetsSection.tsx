import { fmt, fmtKcal, plural } from '../../core/format.ts';
import type { Target } from '../../core/types.ts';
import { budgetOn } from '../../db/targets.ts';
import { Icon, List, MacroDots, MACROS, Row } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';

const spoken = (target: Target) =>
  [
    `Cibles, ${fmt(target.kcal)} ${plural(target.kcal, 'kilocalorie')}`,
    ...MACROS.map(({ key, label }) => `${label.toLowerCase()} ${fmt(target[key])} ${plural(target[key], 'gramme')}`),
  ].join(', ');

/** Les quatre nombres du jour (partie 6). */
export function TargetsSection() {
  const today = useNav((state) => state.today);
  const target = useLive((db) => budgetOn(db, today), [today]);
  return (
    <List>
      <Row
        title="Cibles"
        value={target === undefined ? null : target ? fmtKcal(target.kcal) : 'À choisir'}
        detail={target && <MacroDots protein={target.protein} carbs={target.carbs} fat={target.fat} />}
        leading={<Icon name="edit" />}
        spoken={target ? spoken(target) : undefined}
        onPress={() => push({ name: 'targets' })}
      />
    </List>
  );
}
