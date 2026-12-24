import { fmtKcal } from '../../core/format.ts';
import { fmtQuantity, spokenLine } from '../../core/measure.ts';
import { stateOf } from '../../core/search.ts';
import type { Food, FoodUnit } from '../../core/types.ts';
import type { LineView } from '../../db/journal.ts';
import { foodMenu } from '../add/foodMenu.ts';
import { Row, StateTag } from '../kit/index.ts';
import { LineEditor } from './LineEditor.tsx';

interface LineRowProps {
  line: LineView;
  /** Sa fiche, si elle existe encore. */
  card: { food: Food; units: FoodUnit[] } | null;
  open: boolean;
  onToggle: () => void;
  onChangeFood: () => void;
  onDelete: () => void;
}

export function LineRow({ line, card, open, onToggle, onChangeFood, onDelete }: LineRowProps) {
  const { name, basis, amounts } = line;
  return (
    <Row
      title={name}
      tags={<StateTag state={stateOf(name)} />}
      detail={fmtQuantity(line, basis)}
      value={fmtKcal(amounts.kcal)}
      spoken={spokenLine(name, line, basis, amounts.kcal)}
      onPress={onToggle}
      menu={[
        { label: "Changer l'aliment", icon: 'edit', run: onChangeFood },
        ...(card?.food.source === 'personal' ? foodMenu(card.food) : []),
      ]}
      onDelete={onDelete}
    >
      {/* Une fiche qui se compte autrement qu'à la saisie ne prête plus ses mesures. */}
      {open && <LineEditor line={line} units={card?.food.basis === basis ? card.units : []} />}
    </Row>
  );
}
