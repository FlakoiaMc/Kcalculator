import { fmtKcal } from '../../core/format.ts';
import { budgetOn } from '../../db/targets.ts';
import { Icon, List, MacroDots, Row } from '../kit/index.ts';
import { useLive } from '../live.ts';
import { push, useNav } from '../nav.ts';
import { spokenTarget } from '../targets/spoken.ts';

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
        spoken={target ? spokenTarget('Cibles', target) : undefined}
        onPress={() => push({ name: 'targets' })}
      />
    </List>
  );
}
